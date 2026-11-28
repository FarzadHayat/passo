import { useEffect, useRef, useState } from 'react'
import { grooveEngine } from '../audio/GrooveEngine'
import { getStyleById } from '../styles/registry'
import { useTrainerStore } from '../store/useTrainerStore'
import type { ManualTriggerKind, PlaybackTelemetry, SectionPhase } from '../types/music'

export interface DiscreteStageState {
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

export const PHASE_LABELS: Record<SectionPhase, string> = {
  groove: 'Groove',
  lift: 'Lift',
  build: 'Build',
  break: 'Break',
  drop: 'Drop',
  'half-time': 'Half-Time',
}

export const TRIGGER_ITEMS: readonly { kind: ManualTriggerKind; label: string; keyHint: string }[] = [
  { kind: 'break', label: 'Break', keyHint: 'B' },
  { kind: 'drop', label: 'Drop', keyHint: 'D' },
  { kind: 'half-time', label: 'Half-Time', keyHint: 'H' },
]

export function formatTelegraph(state: DiscreteStageState, isPlaying: boolean): string | null {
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

export function useStageTelemetry() {
  const styleId = useTrainerStore((s) => s.styleId)
  const countingModeId = useTrainerStore((s) => s.countingModeId)
  const phraseFrequency = useTrainerStore((s) => s.phraseFrequency)
  const isPlaying = useTrainerStore((s) => s.isPlaying)
  const triggerManual = useTrainerStore((s) => s.triggerManual)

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

  const handleManualTrigger = (kind: ManualTriggerKind) => {
    triggerManual(kind)
    const nextQueued = grooveEngine.getTelemetry().queuedTrigger
    if (discreteRef.current.queuedTrigger !== nextQueued) {
      discreteRef.current = { ...discreteRef.current, queuedTrigger: nextQueued }
      setLive(discreteRef.current)
    }
  }

  return {
    stageRef,
    live,
    handleManualTrigger,
  }
}
