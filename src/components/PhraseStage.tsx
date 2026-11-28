import { STAGE_HINTS, TRIGGER_HINTS } from '../data/controlHints'
import {
  PHASE_LABELS,
  TRIGGER_ITEMS,
  formatTelegraph,
  useStageTelemetry,
} from '../hooks/useStageTelemetry'
import { getStyleById } from '../styles/registry'
import { useTrainerStore } from '../store/useTrainerStore'
import { DjBeatgrid } from './DjBeatgrid'
import { HintButton } from './HintButton'

const STEP_ROLE_LABELS: readonly string[] = ['Boom', '·', 'Chick', 'Chick', 'Boom', '·', 'Chick', 'Chick']

export function PhraseStage() {
  const styleId = useTrainerStore((s) => s.styleId)
  const bpm = useTrainerStore((s) => s.bpm)
  const countingModeId = useTrainerStore((s) => s.countingModeId)
  const phraseFrequency = useTrainerStore((s) => s.phraseFrequency)
  const isPlaying = useTrainerStore((s) => s.isPlaying)
  const togglePlay = useTrainerStore((s) => s.togglePlay)
  const nudgeBpm = useTrainerStore((s) => s.nudgeBpm)
  const tapTempo = useTrainerStore((s) => s.tapTempo)

  const { stageRef, live, handleManualTrigger } = useStageTelemetry()

  const style = getStyleById(styleId)
  const telegraph = formatTelegraph(live, isPlaying)
  const isEventPhase =
    live.phase === 'build' ||
    live.phase === 'break' ||
    live.phase === 'drop' ||
    live.phase === 'half-time'

  const activeMode =
    style.countingModes.find((m) => m.id === countingModeId) ?? style.countingModes[0]
  const stepCount = style.meter.danceCountsPerBar
  const phraseBarCount = live.phraseBars

  return (
    <section
      ref={stageRef}
      className="stage-shell"
      aria-label="Live groove stage"
      data-playing={isPlaying ? 'true' : 'false'}
      data-step-kind={isPlaying ? live.stepKind : 'idle'}
      data-phase={live.phase}
    >
      <div className="stage-inner">
        <div className="stage-meta-row">
          <div className="stage-identity">
            <span className="stage-style-name">{style.name}</span>
            <span className="stage-phase-badge" data-phase={live.phase}>
              {PHASE_LABELS[live.phase]}
            </span>
          </div>

          <div className="stage-telegraph-slot">
            {telegraph ? (
              <span className="telegraph-pill" role="status">
                {telegraph}
              </span>
            ) : (
              <span className="stage-bar-readout">
                Bar {live.barInPhrase + 1} / {phraseBarCount}
              </span>
            )}
          </div>
        </div>

        <div className="stage-focal">
          <DjBeatgrid
            activeLabel={live.activeLabel}
            stepKind={live.stepKind}
            phase={live.phase}
            barInPhrase={live.barInPhrase}
            phraseBars={phraseBarCount}
            danceCountInBar={live.danceCountInBar}
            stepCount={stepCount}
            modeLabel={activeMode.label}
            queuedTrigger={live.queuedTrigger}
          />
        </div>

        <div className="stage-rails" aria-hidden="true">
          <div className="count-strip">
            {Array.from({ length: stepCount }, (_, idx) => {
              const countNum = idx + 1
              const isActive = isPlaying && live.danceCountInBar === countNum
              const isBoom = countNum === 1 || countNum === 5
              const isChick = countNum === 3 || countNum === 4 || countNum === 7 || countNum === 8
              const roleLabel = STEP_ROLE_LABELS[idx] ?? '·'
              return (
                <div
                  key={countNum}
                  className="count-dot"
                  data-active={isActive ? 'true' : 'false'}
                  data-role={isBoom ? 'boom' : isChick ? 'chick' : 'bridge'}
                >
                  <span className="count-dot__pip" />
                  <span className="count-dot__num">{countNum}</span>
                  <span className="count-dot__sub">{roleLabel}</span>
                </div>
              )
            })}
          </div>

          <div
            className="phrase-rail"
            style={{ gridTemplateColumns: `repeat(${phraseBarCount}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: phraseBarCount }, (_, barIdx) => {
              const isCurrentBar = isPlaying && live.barInPhrase === barIdx
              const isPastBar = isPlaying && live.barInPhrase > barIdx
              const isTurnBar = phraseFrequency !== 'off' && barIdx === phraseBarCount - 1
              return (
                <div
                  key={barIdx}
                  className="phrase-bar"
                  data-active={isCurrentBar ? 'true' : 'false'}
                  data-past={isPastBar ? 'true' : 'false'}
                  data-turn={isTurnBar ? 'true' : 'false'}
                  data-event={isCurrentBar && isEventPhase ? 'true' : 'false'}
                >
                  <span className="phrase-bar__fill" />
                </div>
              )
            })}
          </div>
        </div>

        <div className="stage-controls-deck">
          <div className="stage-transport">
            <button
              type="button"
              className="transport-play"
              data-playing={isPlaying ? 'true' : 'false'}
              onClick={() => {
                void togglePlay()
              }}
              aria-label={isPlaying ? 'Stop groove' : 'Play groove'}
            >
              {isPlaying ? (
                <svg className="transport-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" />
                </svg>
              ) : (
                <svg className="transport-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M7.5 5.25L19 12L7.5 18.75V5.25Z" fill="currentColor" />
                </svg>
              )}
              <span>{isPlaying ? 'Stop' : 'Play'}</span>
            </button>

            <div className="bpm-cluster" role="group" aria-label="Tempo controls">
              <button
                type="button"
                className="bpm-step-btn"
                onClick={() => nudgeBpm(-1)}
                aria-label="Decrease tempo by 1 BPM"
              >
                -1
              </button>

              <div className="bpm-readout">
                <span className="bpm-readout__num">{bpm}</span>
                <span className="bpm-readout__unit">BPM</span>
              </div>

              <button
                type="button"
                className="bpm-step-btn"
                onClick={() => nudgeBpm(1)}
                aria-label="Increase tempo by 1 BPM"
              >
                +1
              </button>

              <HintButton
                className="bpm-util-btn"
                onClick={tapTempo}
                aria-label="Tap tempo"
                hintTitle={STAGE_HINTS.tap.title}
                hint={STAGE_HINTS.tap.body}
              >
                Tap
              </HintButton>
            </div>
          </div>

          <div className="trigger-pads" role="group" aria-label="Live musicality triggers">
            {TRIGGER_ITEMS.map(({ kind, label, keyHint }) => {
              const isQueued = live.queuedTrigger === kind
              const isLive = isPlaying && live.phase === kind
              const stateText = isLive ? 'Live now' : isQueued ? 'Armed · next bar' : 'Tap to arm'
              const hint = TRIGGER_HINTS[kind]
              return (
                <HintButton
                  key={kind}
                  className="trigger-pad"
                  onClick={() => handleManualTrigger(kind)}
                  aria-pressed={isQueued || isLive}
                  data-kind={kind}
                  data-state={isQueued ? 'queued' : isLive ? 'active' : 'idle'}
                  hintTitle={hint.title}
                  hint={hint.body}
                >
                  <span className="trigger-pad__top" aria-hidden="true">
                    <span className="trigger-pad__led" />
                    <kbd className="trigger-pad__key">{keyHint}</kbd>
                  </span>
                  <span className="trigger-pad__body">
                    <span className="trigger-pad__label">{label}</span>
                    <span className="trigger-pad__state" aria-hidden="true">
                      {stateText}
                    </span>
                  </span>
                </HintButton>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
