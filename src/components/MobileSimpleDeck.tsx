import { useState } from 'react'
import { FREQUENCY_HINTS, STAGE_HINTS, TRIGGER_HINTS } from '../data/controlHints'
import {
  PHASE_LABELS,
  TRIGGER_ITEMS,
  formatTelegraph,
  useStageTelemetry,
} from '../hooks/useStageTelemetry'
import { getStyleById } from '../styles/registry'
import { useTrainerStore } from '../store/useTrainerStore'
import type { PhraseFrequency } from '../types/music'
import { BarFader } from './BarFader'
import { HintButton } from './HintButton'
import { StyleSheetDialog } from './StyleSheetDialog'

const FREQUENCY_OPTIONS: readonly { value: PhraseFrequency; label: string; ariaLabel: string }[] = [
  { value: 'off', label: 'Off', ariaLabel: 'Phrase events off' },
  { value: '16', label: '16', ariaLabel: 'Every 16 counts' },
  { value: '32', label: '32', ariaLabel: 'Every 32 counts' },
  { value: 'surprise', label: 'Surprise', ariaLabel: 'Surprise phrase events' },
]

function getEnergyLabel(percent: number): string {
  if (percent < 25) return 'Chill'
  if (percent < 55) return 'Groovy'
  if (percent < 82) return 'Club'
  return 'Peak'
}

export function MobileSimpleDeck() {
  const styleId = useTrainerStore((s) => s.styleId)
  const bpm = useTrainerStore((s) => s.bpm)
  const energy = useTrainerStore((s) => s.energy)
  const countingModeId = useTrainerStore((s) => s.countingModeId)
  const phraseFrequency = useTrainerStore((s) => s.phraseFrequency)
  const isPlaying = useTrainerStore((s) => s.isPlaying)

  const stepStyle = useTrainerStore((s) => s.stepStyle)
  const setBpm = useTrainerStore((s) => s.setBpm)
  const nudgeBpm = useTrainerStore((s) => s.nudgeBpm)
  const setEnergy = useTrainerStore((s) => s.setEnergy)
  const setPhraseFrequency = useTrainerStore((s) => s.setPhraseFrequency)
  const togglePlay = useTrainerStore((s) => s.togglePlay)
  const tapTempo = useTrainerStore((s) => s.tapTempo)

  const [styleSheetOpen, setStyleSheetOpen] = useState(false)
  const { stageRef, live, handleManualTrigger } = useStageTelemetry()

  const style = getStyleById(styleId)
  const telegraph = formatTelegraph(live, isPlaying)
  const energyPct = Math.round(energy * 100)
  const energyWord = getEnergyLabel(energyPct)
  const isEventPhase =
    live.phase === 'build' ||
    live.phase === 'break' ||
    live.phase === 'drop' ||
    live.phase === 'half-time'

  const activeMode =
    style.countingModes.find((m) => m.id === countingModeId) ?? style.countingModes[0]
  const stepCount = style.meter.danceCountsPerBar
  const phraseBarCount = live.phraseBars
  const hasTelegraph = telegraph !== null

  return (
    <div className="mobile-deck">
      <section
        ref={stageRef}
        className="stage-shell mobile-stage"
        aria-label="Live groove stage"
        data-playing={isPlaying ? 'true' : 'false'}
        data-step-kind={isPlaying ? live.stepKind : 'idle'}
        data-phase={live.phase}
      >
        <div className="mobile-stage__inner">
          <div className="mobile-stage__top">
            <div className="mobile-style-bar" role="group" aria-label="Groove style selector">
              <button
                type="button"
                className="mobile-style-step"
                onClick={() => stepStyle(-1)}
                aria-label="Previous groove style"
              >
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                  <path d="m12 5-5 5 5 5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>

              <button
                type="button"
                className="mobile-style-trigger"
                onClick={() => setStyleSheetOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={styleSheetOpen}
                aria-label={`Groove style: ${style.name}. Choose style`}
              >
                <span className="mobile-style-trigger__name">{style.name}</span>
                <svg
                  className="mobile-style-trigger__chevron"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  aria-hidden="true"
                >
                  <path d="m6 8 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>

              <button
                type="button"
                className="mobile-style-step"
                onClick={() => stepStyle(1)}
                aria-label="Next groove style"
              >
                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                  <path d="m8 5 5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>

            {hasTelegraph ? (
              <span className="mobile-phase-pill" data-alert="true" role="status">
                {telegraph}
              </span>
            ) : (
              <span className="mobile-phase-pill" data-phase={live.phase}>
                {PHASE_LABELS[live.phase]}
              </span>
            )}
          </div>

          <div className="mobile-orb" aria-hidden="true">
            <span className="count-orb__ring count-orb__ring--boom" />
            <span className="count-orb__ring count-orb__ring--chick" />

            <div className="mobile-orb__corners">
              <span>{activeMode.label}</span>
              <span>
                Bar {live.barInPhrase + 1} / {phraseBarCount}
              </span>
            </div>

            <span className="mobile-orb__value">{live.activeLabel}</span>
            <span className="mobile-orb__sub">
              {isPlaying ? `${live.danceCountInBar} / ${stepCount}` : style.character}
            </span>
          </div>

          <div className="mobile-rails" aria-hidden="true">
            <div className="mobile-count-strip">
              {Array.from({ length: stepCount }, (_, idx) => {
                const countNum = idx + 1
                const isActive = isPlaying && live.danceCountInBar === countNum
                const isBoom = countNum === 1 || countNum === 5
                const isChick = countNum === 3 || countNum === 4 || countNum === 7 || countNum === 8
                return (
                  <div
                    key={countNum}
                    className="mobile-count-dot"
                    data-active={isActive ? 'true' : 'false'}
                    data-role={isBoom ? 'boom' : isChick ? 'chick' : 'bridge'}
                  >
                    <span className="mobile-count-dot__pip" />
                    <span className="mobile-count-dot__num">{countNum}</span>
                  </div>
                )
              })}
            </div>

            <div
              className="phrase-rail mobile-phrase-rail"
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
        </div>
      </section>

      <div id="controls" className="mobile-controls">
        <div className="mobile-tempo-row" role="group" aria-label="Tempo controls">
          <button
            type="button"
            className="mobile-step-btn"
            onClick={() => nudgeBpm(-1)}
            aria-label="Decrease tempo by 1 BPM"
          >
            -1
          </button>

          <BarFader
            label="Tempo"
            value={bpm}
            min={style.tempo.minBpm}
            max={style.tempo.maxBpm}
            step={1}
            sweetSpot={style.tempo.sweetSpot}
            valueDisplay={String(bpm)}
            valueUnit="BPM"
            valueText={`${bpm} BPM`}
            accent="boom"
            onChange={setBpm}
          />

          <button
            type="button"
            className="mobile-step-btn"
            onClick={() => nudgeBpm(1)}
            aria-label="Increase tempo by 1 BPM"
          >
            +1
          </button>
        </div>

        <BarFader
          label="Energy"
          value={energyPct}
          min={0}
          max={100}
          step={1}
          valueDisplay={`${energyPct}%`}
          valueUnit={energyWord}
          valueText={`${energyPct}% ${energyWord}`}
          accent="chick"
          onChange={(val) => setEnergy(val / 100)}
        />

        <div className="mobile-events-row">
          <span className="mobile-events-row__label" id="mobile-phrase-freq-label">
            Phrasing
          </span>
          <div
            className="mobile-seg-bar"
            role="group"
            aria-labelledby="mobile-phrase-freq-label"
          >
            {FREQUENCY_OPTIONS.map((option) => {
              const hint = FREQUENCY_HINTS[option.value]
              return (
                <HintButton
                  key={option.value}
                  className="mobile-seg-btn"
                  aria-label={option.ariaLabel}
                  aria-pressed={phraseFrequency === option.value}
                  onClick={() => setPhraseFrequency(option.value)}
                  hintTitle={hint.title}
                  hint={hint.body}
                >
                  {option.label}
                </HintButton>
              )
            })}
          </div>
        </div>

        <div className="mobile-pads" role="group" aria-label="Live musicality triggers">
          {TRIGGER_ITEMS.map(({ kind, label }) => {
            const isQueued = live.queuedTrigger === kind
            const isLive = isPlaying && live.phase === kind
            const hint = TRIGGER_HINTS[kind]
            return (
              <HintButton
                key={kind}
                className="mobile-pad"
                onClick={() => handleManualTrigger(kind)}
                aria-pressed={isQueued || isLive}
                data-state={isQueued ? 'queued' : isLive ? 'active' : 'idle'}
                hintTitle={hint.title}
                hint={hint.body}
              >
                <span className="mobile-pad__led" aria-hidden="true" />
                <span>{label}</span>
              </HintButton>
            )
          })}
        </div>

        <div className="mobile-dock">
          <button
            type="button"
            className="transport-play mobile-play"
            onClick={() => {
              void togglePlay()
            }}
            aria-pressed={isPlaying}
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

          <HintButton
            className="mobile-tap"
            onClick={tapTempo}
            aria-label="Tap tempo"
            hintTitle={STAGE_HINTS.tap.title}
            hint={STAGE_HINTS.tap.body}
          >
            Tap
          </HintButton>
        </div>
      </div>

      <StyleSheetDialog open={styleSheetOpen} onClose={() => setStyleSheetOpen(false)} />
    </div>
  )
}
