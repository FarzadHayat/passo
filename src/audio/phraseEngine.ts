import type {
  BreakStyle,
  ManualTriggerKind,
  PhraseFrequency,
  ResolvedBreakStyle,
  SectionPhase,
} from '../types/music'

export const RESOLVED_BREAK_STYLES: readonly ResolvedBreakStyle[] = [
  'hard-drop',
  'hesitation',
  'breath',
  'hit-and-hold',
  'half-time',
]

export interface PhraseConfig {
  phraseFrequency: PhraseFrequency
  breakStyle: BreakStyle
  defaultPhraseBars: 2 | 4
}

export interface StepDirective {
  barInPhrase: number
  phraseBars: number
  totalBars: number
  phase: SectionPhase
  activeEvent: ResolvedBreakStyle | null
  upcomingPhraseEvent: ResolvedBreakStyle | null
  manualRemainingBars: number
  countsUntilEvent: number | null
  queuedTrigger: ManualTriggerKind | null
  patternMode: 'base' | 'lift' | 'halfTime'
  muteDrums: boolean
  muteBass: boolean
  muteChord: boolean
  openPadFilter: boolean
  warmHalfTimeFilter: boolean
  riserStart: boolean
  riserDurationSteps: number
  fillHit: 'none' | 'snare-build' | 'rim-pickup'
  fillVelocity: number
  dropImpact: boolean
  hitAndHoldAccent: boolean
  energyBoost: number
  phraseJustCompleted: boolean
}

const STEPS_PER_BAR = 16

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export class PhraseEngine {
  private readonly rng: () => number
  private phraseIndex = 0
  private totalBars = 0
  private barInPhrase = 0
  private stepInBar = 0
  private phraseBars: 2 | 4 = 4
  private currentPhraseEvent: ResolvedBreakStyle | null = null
  private upcomingPhraseEvent: ResolvedBreakStyle | null = null
  private recentRandomStyles: ResolvedBreakStyle[] = []
  private queuedTrigger: ManualTriggerKind | null = null
  private manualActiveEvent: ResolvedBreakStyle | null = null
  private manualRemainingBars = 0
  private manualStartedBar = 0
  private initialized = false
  private surpriseFlip = false

  constructor(rng?: () => number) {
    this.rng = rng ?? createMulberry32(0x5a04c1ab)
  }

  reset(config?: PhraseConfig): void {
    this.phraseIndex = 0
    this.totalBars = 0
    this.barInPhrase = 0
    this.stepInBar = 0
    this.phraseBars = config ? this.resolveInitialPhraseBars(config) : 4
    this.currentPhraseEvent = null
    this.upcomingPhraseEvent = config ? this.planUpcomingEvent(config) : null
    this.recentRandomStyles = []
    this.queuedTrigger = null
    this.manualActiveEvent = null
    this.manualRemainingBars = 0
    this.manualStartedBar = 0
    this.initialized = Boolean(config)
    this.surpriseFlip = false
  }

  queueManualTrigger(kind: ManualTriggerKind): void {
    this.queuedTrigger = kind
  }

  clearManualTrigger(): void {
    this.queuedTrigger = null
  }

  getQueuedTrigger(): ManualTriggerKind | null {
    return this.queuedTrigger
  }

  getPosition(): { barInPhrase: number; stepInBar: number; phraseBars: number } {
    return {
      barInPhrase: this.barInPhrase,
      stepInBar: this.stepInBar,
      phraseBars: this.phraseBars,
    }
  }

  /**
   * Computes the musical directive for the current step and advances internal
   * position to the next 16th-note step.
   */
  nextStep(config: PhraseConfig): StepDirective {
    if (!this.initialized) {
      this.phraseBars = this.resolveInitialPhraseBars(config)
      this.upcomingPhraseEvent = this.planUpcomingEvent(config)
      this.initialized = true
    }

    const bar = this.barInPhrase
    const step = this.stepInBar
    const phraseJustCompleted = this.phraseIndex > 0 && bar === 0 && step === 0

    // Keep phrase bars aligned if user changed phraseFrequency cleanly at bar 0 step 0
    if (bar === 0 && step === 0) {
      if (config.phraseFrequency === '16') {
        this.phraseBars = 2
      } else if (config.phraseFrequency === '32') {
        this.phraseBars = 4
      } else if (config.phraseFrequency === 'off') {
        this.phraseBars = config.defaultPhraseBars
      }
      if (config.phraseFrequency === 'off') {
        this.upcomingPhraseEvent = null
      } else if (!this.upcomingPhraseEvent) {
        this.upcomingPhraseEvent = this.planUpcomingEvent(config)
      }
    }

    // If user changed breakStyle explicitly from a fixed style to another, update upcoming event
    if (
      config.phraseFrequency !== 'off' &&
      config.breakStyle !== 'random' &&
      this.upcomingPhraseEvent !== config.breakStyle &&
      bar < this.phraseBars - 1
    ) {
      this.upcomingPhraseEvent = config.breakStyle
    }

    if (config.phraseFrequency === 'off') {
      this.upcomingPhraseEvent = null
    }

    const directive = this.evaluateStep(config, bar, step, phraseJustCompleted)
    this.advancePosition(config)
    return directive
  }

  private resolveInitialPhraseBars(config: PhraseConfig): 2 | 4 {
    if (config.phraseFrequency === '16') return 2
    if (config.phraseFrequency === '32') return 4
    if (config.phraseFrequency === 'surprise') {
      return this.rng() < 0.5 ? 2 : 4
    }
    return config.defaultPhraseBars
  }

  private resolveNextPhraseBars(config: PhraseConfig): 2 | 4 {
    if (config.phraseFrequency === '16') return 2
    if (config.phraseFrequency === '32') return 4
    if (config.phraseFrequency === 'surprise') {
      this.surpriseFlip = !this.surpriseFlip
      const roll = this.rng()
      if (roll < 0.35) {
        return this.surpriseFlip ? 2 : 4
      }
      return this.phraseBars === 2 ? 4 : 2
    }
    return config.defaultPhraseBars
  }

  private planUpcomingEvent(config: PhraseConfig): ResolvedBreakStyle | null {
    if (config.phraseFrequency === 'off') {
      return null
    }
    if (config.phraseFrequency === 'surprise' && config.breakStyle === 'random') {
      return this.pickRandomBreakStyle()
    }
    if (config.breakStyle === 'random') {
      return this.pickRandomBreakStyle()
    }
    return config.breakStyle
  }

  private pickRandomBreakStyle(): ResolvedBreakStyle {
    const len = this.recentRandomStyles.length
    const blocked: ResolvedBreakStyle | null =
      len >= 2 &&
      this.recentRandomStyles[len - 1] === this.recentRandomStyles[len - 2]
        ? this.recentRandomStyles[len - 1]
        : null

    // Also strongly prefer not repeating the immediate previous style
    const last = len >= 1 ? this.recentRandomStyles[len - 1] : null
    const pool = RESOLVED_BREAK_STYLES.filter(
      (style) => style !== blocked && style !== last,
    )
    const candidates = pool.length > 0 ? pool : RESOLVED_BREAK_STYLES.filter((s) => s !== blocked)
    const index = Math.min(
      candidates.length - 1,
      Math.floor(this.rng() * candidates.length),
    )
    const picked = candidates[index]
    this.recentRandomStyles.push(picked)
    if (this.recentRandomStyles.length > 6) {
      this.recentRandomStyles.shift()
    }
    return picked
  }

  private resolveManualBreakStyle(
    trigger: ManualTriggerKind,
    config: PhraseConfig,
  ): ResolvedBreakStyle {
    if (trigger === 'drop') return 'hard-drop'
    if (trigger === 'half-time') return 'half-time'
    // trigger === 'break'
    if (config.breakStyle === 'breath' || config.breakStyle === 'hit-and-hold') {
      return config.breakStyle
    }
    if (config.breakStyle === 'hesitation') {
      return 'hesitation'
    }
    return this.rng() < 0.5 ? 'breath' : 'hit-and-hold'
  }

  private evaluateStep(
    config: PhraseConfig,
    bar: number,
    step: number,
    phraseJustCompleted: boolean,
  ): StepDirective {
    const phraseBars = this.phraseBars
    const isLastBarOfPhrase = bar === phraseBars - 1
    const countsLeftInBar = 8 - Math.floor(step / 2)

    const base: StepDirective = {
      barInPhrase: bar,
      phraseBars,
      totalBars: this.totalBars,
      phase: 'groove',
      activeEvent: null,
      upcomingPhraseEvent: this.upcomingPhraseEvent,
      manualRemainingBars: this.manualRemainingBars,
      countsUntilEvent: null,
      queuedTrigger: this.queuedTrigger,
      patternMode: 'base',
      muteDrums: false,
      muteBass: false,
      muteChord: false,
      openPadFilter: false,
      warmHalfTimeFilter: false,
      riserStart: false,
      riserDurationSteps: 0,
      fillHit: 'none',
      fillVelocity: 0,
      dropImpact: false,
      hitAndHoldAccent: false,
      energyBoost: 1,
      phraseJustCompleted,
    }

    // 1. Active manual event takes precedence on arrival bars
    if (this.manualActiveEvent && this.manualRemainingBars > 0) {
      const barsElapsed = this.manualStartedBar
      this.applyArrivalEvent(base, this.manualActiveEvent, barsElapsed, step, phraseBars)
    } else if (this.currentPhraseEvent) {
      // 2. Active scheduled phrase event (fires on bar 0, or bars 0..1 for 32-count half-time)
      this.applyArrivalEvent(base, this.currentPhraseEvent, bar, step, phraseBars)
    }

    // 3. Natural subtle musical lift on bar 2 of 4-bar phrase, or bar 4 (index 3) when phraseFrequency is off
    if (base.phase === 'groove') {
      if (config.phraseFrequency === 'off') {
        if (isLastBarOfPhrase) {
          base.phase = 'lift'
          base.patternMode = 'lift'
        }
      } else if (phraseBars === 4 && bar === 2 && !this.manualActiveEvent) {
        base.phase = 'lift'
        base.patternMode = 'lift'
      }
    }

    // 4. Manual trigger telegraphing (always overrides approach for remaining steps of current bar)
    if (this.queuedTrigger) {
      const targetStyle = this.resolveManualBreakStyle(this.queuedTrigger, config)
      base.activeEvent = targetStyle
      base.countsUntilEvent = countsLeftInBar

      if (this.queuedTrigger === 'drop') {
        this.applyHardDropApproach(base, step)
      } else if (this.queuedTrigger === 'break' && targetStyle === 'hesitation') {
        this.applyHesitationApproach(base, step)
      } else if (base.phase === 'groove') {
        base.phase = 'lift'
        base.patternMode = 'lift'
      }
      return base
    }

    // 5. Scheduled phrase-end approach (final bar of phrase when phraseFrequency !== 'off')
    if (
      config.phraseFrequency !== 'off' &&
      isLastBarOfPhrase &&
      this.upcomingPhraseEvent &&
      !(this.manualActiveEvent && this.manualRemainingBars > 0)
    ) {
      base.activeEvent = this.upcomingPhraseEvent
      base.countsUntilEvent = countsLeftInBar

      if (this.upcomingPhraseEvent === 'hard-drop') {
        this.applyHardDropApproach(base, step)
      } else if (this.upcomingPhraseEvent === 'hesitation') {
        this.applyHesitationApproach(base, step)
      } else {
        base.phase = 'lift'
        base.patternMode = 'lift'
      }
    }

    return base
  }

  private applyHardDropApproach(directive: StepDirective, step: number): void {
    directive.phase = 'build'
    directive.patternMode = 'lift'
    directive.energyBoost = 1 + (step / STEPS_PER_BAR) * 0.14

    if (step === 0) {
      directive.riserStart = true
      directive.riserDurationSteps = 14
    }

    if (step >= 10 && step <= 13) {
      directive.fillHit = 'snare-build'
      directive.fillVelocity = 0.54 + (step - 10) * 0.13
    } else if (step >= 14) {
      // 2-step silence cutout for anticipation right before beat 1 drop
      directive.muteDrums = true
      directive.muteBass = true
      directive.muteChord = true
    }
  }

  private applyHesitationApproach(directive: StepDirective, step: number): void {
    if (step >= 12) {
      directive.phase = 'break'
      directive.muteDrums = true
      directive.muteBass = true
      directive.muteChord = false
    } else {
      directive.phase = 'lift'
      directive.patternMode = 'lift'
    }
  }

  private applyArrivalEvent(
    directive: StepDirective,
    event: ResolvedBreakStyle,
    eventBarOffset: number,
    step: number,
    phraseBars: 2 | 4,
  ): void {
    switch (event) {
      case 'hard-drop': {
        if (eventBarOffset === 0) {
          directive.phase = 'drop'
          directive.activeEvent = 'hard-drop'
          directive.patternMode = 'lift'
          directive.energyBoost = 1.12
          if (step === 0) {
            directive.dropImpact = true
          }
        }
        break
      }
      case 'hesitation': {
        if (eventBarOffset === 0) {
          directive.phase = 'drop'
          directive.activeEvent = 'hesitation'
          directive.patternMode = 'lift'
          directive.energyBoost = 1.08
        }
        break
      }
      case 'breath': {
        if (eventBarOffset === 0) {
          if (step < 8) {
            directive.phase = 'break'
            directive.activeEvent = 'breath'
            directive.muteDrums = true
            directive.muteBass = true
            directive.muteChord = false
            directive.openPadFilter = true
          } else {
            directive.phase = 'groove'
            directive.activeEvent = 'breath'
            directive.patternMode = 'base'
          }
        }
        break
      }
      case 'hit-and-hold': {
        if (eventBarOffset === 0) {
          if (step === 0) {
            directive.phase = 'break'
            directive.activeEvent = 'hit-and-hold'
            directive.hitAndHoldAccent = true
            directive.muteDrums = true
            directive.muteBass = true
            directive.muteChord = true
          } else if (step < 8) {
            directive.phase = 'break'
            directive.activeEvent = 'hit-and-hold'
            directive.muteDrums = true
            directive.muteBass = true
            directive.muteChord = true
          } else {
            directive.phase = 'groove'
            directive.activeEvent = 'hit-and-hold'
            directive.patternMode = 'base'
          }
        }
        break
      }
      case 'half-time': {
        const halfTimeBars = phraseBars === 4 ? 2 : 1
        if (eventBarOffset < halfTimeBars) {
          directive.phase = 'half-time'
          directive.activeEvent = 'half-time'
          directive.patternMode = 'halfTime'
          directive.warmHalfTimeFilter = true
        }
        break
      }
    }
  }

  private advancePosition(config: PhraseConfig): void {
    this.stepInBar += 1
    if (this.stepInBar < STEPS_PER_BAR) {
      return
    }

    // Bar boundary reached
    this.stepInBar = 0
    this.totalBars += 1

    // Progress or clear active manual event
    if (this.manualActiveEvent && this.manualRemainingBars > 0) {
      this.manualRemainingBars -= 1
      this.manualStartedBar += 1
      if (this.manualRemainingBars === 0) {
        this.manualActiveEvent = null
        this.manualStartedBar = 0
      }
    }

    // Activate any queued manual trigger cleanly on the bar boundary
    const armed = this.queuedTrigger
    if (armed) {
      this.queuedTrigger = null
      const resolved = this.resolveManualBreakStyle(armed, config)
      this.manualActiveEvent = resolved
      this.manualStartedBar = 0
      this.manualRemainingBars =
        resolved === 'half-time' && this.phraseBars === 4 ? 2 : 1
    }

    // Advance bar / phrase counters
    this.barInPhrase += 1
    if (this.barInPhrase >= this.phraseBars) {
      this.barInPhrase = 0
      this.phraseIndex += 1
      this.currentPhraseEvent =
        config.phraseFrequency === 'off' ? null : this.upcomingPhraseEvent
      this.phraseBars = this.resolveNextPhraseBars(config)
      this.upcomingPhraseEvent = this.planUpcomingEvent(config)
    }
  }
}
