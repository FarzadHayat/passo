import { useEffect, useRef, useState } from 'react'
import { grooveEngine } from '../audio/GrooveEngine'
import { STAGE_HINTS, TRIGGER_HINTS } from '../data/controlHints'
import { getStyleById } from '../styles/registry'
import { useTrainerStore } from '../store/useTrainerStore'
import type { ManualTriggerKind, PlaybackTelemetry, SectionPhase } from '../types/music'
import { HintButton } from './HintButton'

interface DiscreteStageState {
  stepInBar: number
  barInPhrase: number
  phraseBars: number
  danceCountInBar: number
  activeLabel: string
  stepKind: 'boom' | 'chick' | 'rest'
  phase: SectionPhase
  countsUntilEvent: number | null
  queuedTrigger: ManualTriggerKind | null
}

const PHASE_LABELS: Record<SectionPhase, string> = {
  groove: 'Groove',
  lift: 'Lift',
  build: 'Build',
  break: 'Break',
  drop: 'Drop',
  'half-time': 'Half-Time',
}

const TRIGGER_ITEMS: readonly { kind: ManualTriggerKind; label: string; keyHint: string }[] = [
  { kind: 'break', label: 'Break', keyHint: 'B' },
  { kind: 'drop', label: 'Drop', keyHint: 'D' },
  { kind: 'half-time', label: 'Half-Time', keyHint: 'H' },
]

function formatTelegraph(state: DiscreteStageState, isPlaying: boolean): string | null {
  if (state.queuedTrigger) {
    if (state.queuedTrigger === 'half-time') return 'Armed: Half-Time'
    if (state.queuedTrigger === 'drop') return 'Armed: Drop'
    return 'Armed: Break'
  }
  if (!isPlaying) return null
  if (state.phase === 'break') return 'Break'
  if (state.phase === 'drop') return 'Drop'
  if (state.phase === 'half-time') return 'Half-Time'
  if (state.countsUntilEvent !== null && state.countsUntilEvent > 0) {
    const word = state.phase === 'build' ? 'Drop' : 'Break'
    return `${word} in ${state.countsUntilEvent}`
  }
  return null
}

function buildIdleState(
  styleId: string,
  countingModeId: string,
  phraseFrequency: string,
): DiscreteStageState {
  const style = getStyleById(styleId)
  const mode =
    style.countingModes.find((item) => item.id === countingModeId) ?? style.countingModes[0]
  const phraseBars = phraseFrequency === '16' ? 2 : style.meter.defaultPhraseBars
  return {
    stepInBar: 0,
    barInPhrase: 0,
    phraseBars,
    danceCountInBar: 1,
    activeLabel: mode?.stepLabels[0] ?? '1',
    stepKind: 'boom',
    phase: 'groove',
    countsUntilEvent: null,
    queuedTrigger: null,
  }
}

function hasDiscreteChange(a: DiscreteStageState, b: PlaybackTelemetry): boolean {
  return (
    a.stepInBar !== b.stepInBar ||
    a.barInPhrase !== b.barInPhrase ||
    a.phraseBars !== b.phraseBars ||
    a.danceCountInBar !== b.danceCountInBar ||
    a.activeLabel !== b.activeLabel ||
    a.stepKind !== b.stepKind ||
    a.phase !== b.phase ||
    a.countsUntilEvent !== b.countsUntilEvent ||
    a.queuedTrigger !== b.queuedTrigger
  )
}

export function PhraseStage() {
  const styleId = useTrainerStore((s) => s.styleId)
  const bpm = useTrainerStore((s) => s.bpm)
  const showDoubleTime = useTrainerStore((s) => s.showDoubleTime)
  const countingModeId = useTrainerStore((s) => s.countingModeId)
  const phraseFrequency = useTrainerStore((s) => s.phraseFrequency)
  const isPlaying = useTrainerStore((s) => s.isPlaying)
  const togglePlay = useTrainerStore((s) => s.togglePlay)
  const nudgeBpm = useTrainerStore((s) => s.nudgeBpm)
  const setShowDoubleTime = useTrainerStore((s) => s.setShowDoubleTime)
  const tapTempo = useTrainerStore((s) => s.tapTempo)
  const triggerManual = useTrainerStore((s) => s.triggerManual)

  const style = getStyleById(styleId)
  const stageRef = useRef<HTMLElement | null>(null)
  const discreteRef = useRef<DiscreteStageState>(
    buildIdleState(styleId, countingModeId, phraseFrequency),
  )
  const [live, setLive] = useState<DiscreteStageState>(() =>
    buildIdleState(styleId, countingModeId, phraseFrequency),
  )

  useEffect(() => {
    if (!isPlaying) {
      const idle = buildIdleState(styleId, countingModeId, phraseFrequency)
      discreteRef.current = idle
      setLive(idle)
      if (stageRef.current) {
        stageRef.current.style.setProperty('--pulse-boom', '0')
        stageRef.current.style.setProperty('--pulse-chick', '0')
      }
      return
    }

    let rafId = 0
    const tick = () => {
      const telemetry = grooveEngine.getTelemetry()
      const el = stageRef.current
      if (el) {
        el.style.setProperty('--pulse-boom', telemetry.pulseBoom.toFixed(3))
        el.style.setProperty('--pulse-chick', telemetry.pulseChick.toFixed(3))
      }

      if (hasDiscreteChange(discreteRef.current, telemetry)) {
        const next: DiscreteStageState = {
          stepInBar: telemetry.stepInBar,
          barInPhrase: telemetry.barInPhrase,
          phraseBars: telemetry.phraseBars,
          danceCountInBar: telemetry.danceCountInBar,
          activeLabel: telemetry.activeLabel || discreteRef.current.activeLabel,
          stepKind: telemetry.stepKind,
          phase: telemetry.phase,
          countsUntilEvent: telemetry.countsUntilEvent,
          queuedTrigger: telemetry.queuedTrigger,
        }
        discreteRef.current = next
        setLive(next)
      }

      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(rafId)
    }
  }, [isPlaying, styleId, countingModeId, phraseFrequency])

  const displayBpm = showDoubleTime ? bpm * style.tempo.doubleTimeMultiplier : bpm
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

  const handleManualTrigger = (kind: ManualTriggerKind) => {
    triggerManual(kind)
    const nextQueued = grooveEngine.getTelemetry().queuedTrigger
    if (discreteRef.current.queuedTrigger !== nextQueued) {
      discreteRef.current = { ...discreteRef.current, queuedTrigger: nextQueued }
      setLive(discreteRef.current)
    }
  }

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
          <div className="pocket-meter pocket-meter--boom" aria-hidden="true">
            <span className="pocket-meter__fill" />
            <span className="pocket-meter__tag">Boom</span>
          </div>

          <div className="count-orb" aria-hidden="true">
            <span className="count-orb__ring count-orb__ring--boom" />
            <span className="count-orb__ring count-orb__ring--chick" />
            <span className="count-orb__value">{live.activeLabel}</span>
            <span className="count-orb__sub">
              {isPlaying ? `${live.danceCountInBar} / ${stepCount}` : activeMode.label}
            </span>
          </div>

          <div className="pocket-meter pocket-meter--chick" aria-hidden="true">
            <span className="pocket-meter__fill" />
            <span className="pocket-meter__tag">Chick</span>
          </div>
        </div>

        <div className="stage-rails" aria-hidden="true">
          <div className="count-strip">
            {Array.from({ length: stepCount }, (_, idx) => {
              const countNum = idx + 1
              const isActive = isPlaying && live.danceCountInBar === countNum
              const isBoom = countNum === 1 || countNum === 5
              const isChick = countNum === 3 || countNum === 4 || countNum === 7 || countNum === 8
              return (
                <div
                  key={countNum}
                  className="count-dot"
                  data-active={isActive ? 'true' : 'false'}
                  data-role={isBoom ? 'boom' : isChick ? 'chick' : 'bridge'}
                >
                  <span className="count-dot__pip" />
                  <span className="count-dot__num">{countNum}</span>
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

        <div className="stage-transport">
          <button
            type="button"
            className="transport-play"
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
              <span className="bpm-readout__num">{displayBpm}</span>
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
              onClick={() => setShowDoubleTime(!showDoubleTime)}
              aria-pressed={showDoubleTime}
              aria-label="Toggle double-time BPM display"
              hintTitle={STAGE_HINTS.doubleTime.title}
              hint={STAGE_HINTS.doubleTime.body}
            >
              x2
            </HintButton>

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

          <div className="trigger-pads" role="group" aria-label="Live musicality triggers">
            {TRIGGER_ITEMS.map(({ kind, label, keyHint }) => {
              const isQueued = live.queuedTrigger === kind
              const isLive = isPlaying && live.phase === kind
              const hint = TRIGGER_HINTS[kind]
              return (
                <HintButton
                  key={kind}
                  className="trigger-pad"
                  onClick={() => handleManualTrigger(kind)}
                  aria-pressed={isQueued || isLive}
                  data-state={isQueued ? 'queued' : isLive ? 'active' : 'idle'}
                  hintTitle={hint.title}
                  hint={hint.body}
                >
                  <span className="trigger-pad__label">{label}</span>
                  <kbd className="trigger-pad__key" aria-hidden="true">
                    {keyHint}
                  </kbd>
                </HintButton>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
