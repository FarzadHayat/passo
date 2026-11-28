import type {
  DanceStyleDefinition,
  ManualTriggerKind,
  PatternGrid,
  PhraseFrequency,
  ResolvedBreakStyle,
  SectionPhase,
} from '../types/music'

export type BeatgridBarRole =
  | 'groove'
  | 'lift'
  | 'build'
  | 'break'
  | 'drop'
  | 'half-time'
  | 'turn'

export interface BeatgridLookaheadContext {
  isPlaying: boolean
  barInPhrase: number
  phraseBars: number
  phase: SectionPhase
  activeEvent: ResolvedBreakStyle | null
  upcomingPhraseEvent: ResolvedBreakStyle | null
  queuedTrigger: ManualTriggerKind | null
  manualRemainingBars: number
  phraseFrequency: PhraseFrequency
}

export interface BeatgridStepSample {
  tone: 'boom' | 'chick' | 'event' | 'neutral'
  amplitude: number
}

function arrivalRoleForStyle(event: ResolvedBreakStyle | null): BeatgridBarRole {
  if (event === 'hard-drop' || event === 'hesitation') return 'drop'
  if (event === 'breath' || event === 'hit-and-hold') return 'break'
  if (event === 'half-time') return 'half-time'
  return 'turn'
}

export function getBeatgridBarLabel(role: BeatgridBarRole): string | null {
  switch (role) {
    case 'break':
      return 'BREAK'
    case 'drop':
      return 'DROP'
    case 'half-time':
      return 'HALF-TIME'
    case 'build':
      return 'BUILD'
    case 'turn':
      return 'PHRASE TURN'
    default:
      return null
  }
}

/**
 * Resolves the musical role of any bar relative to the currently playing bar
 * (offset 0 = current bar, +1 = next bar, +2 = two bars ahead, <0 = past bar).
 */
export function resolveBeatgridBarRole(
  barOffset: number,
  ctx: BeatgridLookaheadContext,
): BeatgridBarRole {
  if (barOffset < 0) {
    return 'groove'
  }

  if (barOffset === 0) {
    if (!ctx.isPlaying) return 'groove'
    return ctx.phase
  }

  if (barOffset === 1) {
    if (ctx.queuedTrigger === 'break') return 'break'
    if (ctx.queuedTrigger === 'drop') return 'drop'
    if (ctx.queuedTrigger === 'half-time') return 'half-time'

    if (ctx.isPlaying && ctx.phase === 'half-time') {
      if (ctx.manualRemainingBars > 1) return 'half-time'
      if (ctx.phraseBars === 4 && ctx.barInPhrase === 0) return 'half-time'
    }

    if (ctx.phraseFrequency !== 'off') {
      if (ctx.barInPhrase === ctx.phraseBars - 1) {
        return arrivalRoleForStyle(ctx.upcomingPhraseEvent ?? ctx.activeEvent)
      }
      if (ctx.barInPhrase + 1 === ctx.phraseBars - 1) {
        return ctx.upcomingPhraseEvent === 'hard-drop' ? 'build' : 'turn'
      }
    }

    return 'groove'
  }

  // Two or more bars ahead
  if (ctx.phraseFrequency !== 'off') {
    const futureIndex = ctx.barInPhrase + barOffset
    const futureBarInPhrase = futureIndex % ctx.phraseBars
    if (futureBarInPhrase === 0 && futureIndex >= ctx.phraseBars) {
      return arrivalRoleForStyle(ctx.upcomingPhraseEvent)
    }
    if (futureBarInPhrase === ctx.phraseBars - 1) {
      return ctx.upcomingPhraseEvent === 'hard-drop' ? 'build' : 'turn'
    }
  }

  return 'groove'
}

function selectPatternForRole(
  style: DanceStyleDefinition,
  role: BeatgridBarRole,
): PatternGrid {
  if (role === 'half-time') return style.patterns.halfTime
  if (role === 'drop' || role === 'lift' || role === 'build' || role === 'turn') {
    return style.patterns.lift
  }
  return style.patterns.base
}

/**
 * Samples the visual waveform bar height (0..1) and color tone for one 16th-note step
 * using the active dance style's real percussion pattern and bar role.
 */
export function sampleBeatgridStep(
  style: DanceStyleDefinition,
  role: BeatgridBarRole,
  stepInBar: number,
): BeatgridStepSample {
  const step = ((stepInBar % 16) + 16) % 16

  if (role === 'break') {
    if (step === 0) {
      return { tone: 'event', amplitude: 0.96 }
    }
    if (step < 8) {
      return { tone: 'neutral', amplitude: 0.14 }
    }
  }

  if (role === 'build') {
    if (step >= 14) {
      // 2-step silence cutout right before Beat 1 drop
      return { tone: 'neutral', amplitude: 0.1 }
    }
    if (step >= 10) {
      const ramp = 0.62 + (step - 10) * 0.11
      return { tone: 'event', amplitude: Math.min(1, ramp) }
    }
  }

  const pattern = selectPatternForRole(style, role)
  const kick = pattern.kick[step] ?? 0
  const sub = (pattern.sub?.[step] ?? 0) * 0.85
  const boomVel = Math.max(kick, sub)

  const chickVel = Math.max(
    pattern.rim?.[step] ?? 0,
    pattern.clap?.[step] ?? 0,
    pattern.snare?.[step] ?? 0,
    (pattern.hatOpen?.[step] ?? 0) * 0.8,
    (pattern.guira?.[step] ?? 0) * 0.78,
    (pattern.hatClosed?.[step] ?? 0) * 0.62,
  )

  const liftBoost = role === 'drop' ? 1.08 : 1

  if (boomVel >= 0.42 && (step === 0 || step === 8 || boomVel >= chickVel)) {
    return { tone: 'boom', amplitude: Math.min(1, Math.max(0.45, boomVel * liftBoost)) }
  }

  if (chickVel >= 0.34) {
    return { tone: 'chick', amplitude: Math.min(1, Math.max(0.32, chickVel * liftBoost)) }
  }

  const quiet = Math.max(0.16, boomVel * 0.55, chickVel * 0.55)
  return { tone: 'neutral', amplitude: Math.min(0.34, quiet) }
}
