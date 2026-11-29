import { DEFAULT_STYLE_ID, getStyleById } from '../styles/registry'
import type {
  CountingMode,
  DanceStyleDefinition,
  LayerMixState,
  ManualTriggerKind,
  PatternGrid,
  PlaybackTelemetry,
  TrainerSettings,
} from '../types/music'
import { startBackgroundTimer, type BackgroundTimer } from './backgroundTimer'
import { PhraseEngine } from './phraseEngine'
import { SynthEngine } from './synthVoices'

const LOOKAHEAD_MS = 25
const SCHEDULE_AHEAD_SEC = 0.25
/**
 * With the tab hidden or the screen off, ticks can arrive late, so notes are booked
 * further ahead. Settings changes then take effect up to this long later.
 */
const HIDDEN_SCHEDULE_AHEAD_SEC = 1.5
const TRESILLO_STEPS = new Set([3, 6, 11, 14])
const GUIRA_LONG_STEPS = new Set([0, 4, 8, 12])

interface ScheduledTelemetryEvent {
  time: number
  stepDur: number
  telemetry: PlaybackTelemetry
  boomStrength: number
  chickStrength: number
}

function createDefaultSettings(): TrainerSettings {
  const style = getStyleById(DEFAULT_STYLE_ID)
  return {
    styleId: style.id,
    bpm: style.tempo.defaultBpm,
    showDoubleTime: false,
    energy: style.defaults.energy,
    bounce: style.defaults.bounce,
    phraseFrequency: style.defaults.phraseFrequency,
    breakStyle: style.defaults.breakStyle,
    countingModeId: style.defaults.countingModeId,
    cueMode: 'off',
    mix: {
      boom: { level: 0.9, muted: false },
      chick: { level: 0.85, muted: false },
      bass: { level: 0.85, muted: false },
      vibe: { level: 0.75, muted: false },
      cue: { level: 0.65, muted: false },
    },
    tempoRamp: {
      enabled: false,
      stepBpm: 2,
      everyPhrases: 1,
      maxBpm: style.tempo.maxBpm,
    },
    masterVolume: 0.85,
  }
}

function createIdleTelemetry(bpm: number, phraseBars: number): PlaybackTelemetry {
  return {
    isPlaying: false,
    stepInBar: 0,
    barInPhrase: 0,
    phraseBars,
    danceCountInPhrase: 1,
    danceCountInBar: 1,
    activeLabel: '',
    stepKind: 'rest',
    phase: 'groove',
    activeEvent: null,
    countsUntilEvent: null,
    queuedTrigger: null,
    pulseBoom: 0,
    pulseChick: 0,
    currentBpm: bpm,
    totalBars: 0,
    stepProgress: 0,
    upcomingPhraseEvent: null,
    manualRemainingBars: 0,
  }
}

function layerGain(mix: LayerMixState, key: keyof LayerMixState): number {
  const layer = mix[key]
  if (layer.muted) return 0
  return Math.max(0, Math.min(1, layer.level))
}

function resolveCountingMode(
  style: DanceStyleDefinition,
  countingModeId: string,
): CountingMode {
  return (
    style.countingModes.find((mode) => mode.id === countingModeId) ??
    style.countingModes[0]
  )
}

function createAudioContext(): AudioContext {
  const globalObj = globalThis as typeof globalThis & {
    webkitAudioContext?: typeof AudioContext
  }
  const Ctor = globalObj.AudioContext ?? globalObj.webkitAudioContext
  if (!Ctor) {
    throw new Error('Web Audio API is not supported in this environment')
  }
  try {
    return new Ctor({ latencyHint: 'playback' })
  } catch {
    return new Ctor()
  }
}

export class GrooveEngine {
  private ctx: AudioContext | null = null
  private synth: SynthEngine | null = null
  private settings: TrainerSettings = createDefaultSettings()
  private readonly phraseEngine = new PhraseEngine()
  private isPlaying = false
  private timer: BackgroundTimer | null = null
  private nextStepTime = 0
  private currentBpm = this.settings.bpm
  private phrasesCompletedSinceRamp = 0
  private onBpmRamp: ((bpm: number) => void) | null = null

  private telemetryQueue: ScheduledTelemetryEvent[] = []
  private lastTelemetry: PlaybackTelemetry = createIdleTelemetry(
    this.settings.bpm,
    4,
  )
  private lastBoomHitTime = -10
  private lastBoomStrength = 0
  private lastChickHitTime = -10
  private lastChickStrength = 0
  private lastStepTime = 0
  private lastStepDuration = 0.2

  start(settings: TrainerSettings): void {
    this.settings = { ...settings }
    this.currentBpm = settings.bpm
    this.phrasesCompletedSinceRamp = 0

    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = createAudioContext()
      this.synth = new SynthEngine(this.ctx)
    }

    // Synchronous unlock for mobile Safari / iOS AudioContext policies
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    this.unlockAudioContext(this.ctx)

    this.synth?.setMasterVolume(settings.masterVolume)

    const style = getStyleById(settings.styleId)
    this.phraseEngine.reset({
      phraseFrequency: settings.phraseFrequency,
      breakStyle: settings.breakStyle,
      defaultPhraseBars: style.meter.defaultPhraseBars,
    })

    this.telemetryQueue = []
    this.lastBoomHitTime = -10
    this.lastBoomStrength = 0
    this.lastChickHitTime = -10
    this.lastChickStrength = 0
    this.lastStepTime = 0
    this.lastStepDuration = 60 / this.currentBpm / 4

    const initialPhraseBars = this.phraseEngine.getPosition().phraseBars
    this.lastTelemetry = {
      ...createIdleTelemetry(this.currentBpm, initialPhraseBars),
      isPlaying: true,
    }

    this.timer?.stop()
    this.timer = null

    this.isPlaying = true
    this.nextStepTime = this.ctx.currentTime + 0.04

    this.scheduleAhead()
    this.timer = startBackgroundTimer(() => this.scheduleAhead(), LOOKAHEAD_MS)
  }

  stop(): void {
    this.isPlaying = false
    this.timer?.stop()
    this.timer = null
    this.synth?.silenceActiveTails()
    // Notes may be booked up to HIDDEN_SCHEDULE_AHEAD_SEC ahead; mute them. start() restores the volume.
    this.synth?.setMasterVolume(0)
    this.telemetryQueue = []
    this.lastStepTime = 0
    this.phraseEngine.clearManualTrigger()
    this.lastTelemetry = createIdleTelemetry(
      this.currentBpm,
      this.phraseEngine.getPosition().phraseBars,
    )
  }

  updateSettings(settings: TrainerSettings): void {
    const bpmChanged = settings.bpm !== this.settings.bpm
    const rampEnabledChanged =
      settings.tempoRamp.enabled !== this.settings.tempoRamp.enabled

    this.settings = { ...settings }

    if (bpmChanged) {
      this.currentBpm = settings.bpm
      this.phrasesCompletedSinceRamp = 0
    } else if (rampEnabledChanged) {
      this.phrasesCompletedSinceRamp = 0
    }

    this.synth?.setMasterVolume(settings.masterVolume)
  }

  triggerManual(kind: ManualTriggerKind): void {
    this.phraseEngine.queueManualTrigger(kind)
    this.lastTelemetry = {
      ...this.lastTelemetry,
      queuedTrigger: kind,
    }
  }

  clearManualTrigger(): void {
    this.phraseEngine.clearManualTrigger()
    this.lastTelemetry = {
      ...this.lastTelemetry,
      queuedTrigger: null,
    }
  }

  setOnBpmRamp(cb: ((bpm: number) => void) | null): void {
    this.onBpmRamp = cb
  }

  getTelemetry(): PlaybackTelemetry {
    if (!this.isPlaying || !this.ctx) {
      return {
        ...this.lastTelemetry,
        isPlaying: false,
        pulseBoom: 0,
        pulseChick: 0,
        currentBpm: this.currentBpm,
      }
    }

    const now = this.ctx.currentTime
    while (
      this.telemetryQueue.length > 0 &&
      this.telemetryQueue[0].time <= now
    ) {
      const event = this.telemetryQueue.shift()!
      this.lastTelemetry = event.telemetry
      this.lastStepTime = event.time
      this.lastStepDuration = event.stepDur
      if (event.boomStrength > 0) {
        this.lastBoomHitTime = event.time
        this.lastBoomStrength = event.boomStrength
      }
      if (event.chickStrength > 0) {
        this.lastChickHitTime = event.time
        this.lastChickStrength = event.chickStrength
      }
    }

    const boomAge = Math.max(0, now - this.lastBoomHitTime)
    const chickAge = Math.max(0, now - this.lastChickHitTime)
    const rawBoom = this.lastBoomStrength * Math.exp(-boomAge / 0.14)
    const rawChick = this.lastChickStrength * Math.exp(-chickAge / 0.11)
    const stepProgress =
      this.lastStepTime > 0 && this.lastStepDuration > 0
        ? Math.max(0, Math.min(1, (now - this.lastStepTime) / this.lastStepDuration))
        : 0

    return {
      ...this.lastTelemetry,
      isPlaying: true,
      queuedTrigger: this.phraseEngine.getQueuedTrigger(),
      pulseBoom: rawBoom < 0.005 ? 0 : Math.min(1, rawBoom),
      pulseChick: rawChick < 0.005 ? 0 : Math.min(1, rawChick),
      currentBpm: this.currentBpm,
      stepProgress,
    }
  }

  dispose(): void {
    this.stop()
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close()
    }
    this.ctx = null
    this.synth = null
  }

  private unlockAudioContext(ctx: AudioContext): void {
    try {
      const silentBuffer = ctx.createBuffer(1, 1, ctx.sampleRate)
      const src = ctx.createBufferSource()
      src.buffer = silentBuffer
      src.connect(ctx.destination)
      src.start(0)
    } catch {
      // Ignore if context is closing or unavailable
    }
  }

  private scheduleAhead(): void {
    if (!this.isPlaying || !this.ctx || !this.synth) {
      return
    }
    const now = this.ctx.currentTime
    if (this.nextStepTime < now - 0.05) {
      this.nextStepTime = now + 0.03
    }
    const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden'
    const horizon = now + (hidden ? HIDDEN_SCHEDULE_AHEAD_SEC : SCHEDULE_AHEAD_SEC)
    while (this.nextStepTime < horizon) {
      this.scheduleNextStep(this.nextStepTime)
    }
  }

  private scheduleNextStep(baseTime: number): void {
    if (!this.synth) return

    const style = getStyleById(this.settings.styleId)
    const stepPos = this.phraseEngine.getPosition()
    const stepInBar = stepPos.stepInBar

    const directive = this.phraseEngine.nextStep({
      phraseFrequency: this.settings.phraseFrequency,
      breakStyle: this.settings.breakStyle,
      defaultPhraseBars: style.meter.defaultPhraseBars,
    })

    // Handle progressive Tempo Ramp cleanly at phrase completion
    if (directive.phraseJustCompleted && this.settings.tempoRamp.enabled) {
      this.phrasesCompletedSinceRamp += 1
      const targetPhrases = Math.max(1, this.settings.tempoRamp.everyPhrases)
      if (this.phrasesCompletedSinceRamp >= targetPhrases) {
        this.phrasesCompletedSinceRamp = 0
        const nextBpm = Math.min(
          this.settings.tempoRamp.maxBpm,
          this.currentBpm + this.settings.tempoRamp.stepBpm,
        )
        if (nextBpm !== this.currentBpm) {
          this.currentBpm = nextBpm
          this.onBpmRamp?.(nextBpm)
        }
      }
    }

    const stepDur = 60 / this.currentBpm / 4
    const bounce = Math.max(0, Math.min(1, this.settings.bounce))
    const energy = Math.max(0, Math.min(1, this.settings.energy))

    // Swing delay on odd 16th steps (0% to 22% of a 16th note)
    const swingOffset = stepInBar % 2 === 1 ? bounce * 0.22 * stepDur : 0
    const time = baseTime + swingOffset

    const mix = this.settings.mix
    const boomGain = layerGain(mix, 'boom')
    const chickGain = layerGain(mix, 'chick')
    const bassGain = layerGain(mix, 'bass')
    const vibeGain = layerGain(mix, 'vibe')
    const cueGain = layerGain(mix, 'cue')

    const pattern: PatternGrid = style.patterns[directive.patternMode]
    const chordBar =
      style.progression[directive.barInPhrase % style.progression.length]
    const kit = style.kit

    const isTresillo = TRESILLO_STEPS.has(stepInBar)
    const tresilloBoost = isTresillo ? 0.86 + bounce * 0.34 : 1.0
    const energyVelocity = (0.68 + energy * 0.42) * directive.energyBoost
    const clapEnergy = (0.48 + energy * 0.62) * directive.energyBoost

    let boomPulse = 0
    let chickPulse = 0

    // Special phrase transitions: riser, drop impact, hit-and-hold
    if (directive.riserStart && vibeGain > 0) {
      this.synth.triggerRiser(
        time,
        directive.riserDurationSteps * stepDur,
        Math.max(vibeGain, 0.45),
      )
    }

    if (directive.dropImpact) {
      this.synth.triggerDropImpact(time, kit, Math.max(boomGain, vibeGain, 0.5))
      boomPulse = Math.max(boomPulse, 1.0)
    }

    if (directive.hitAndHoldAccent) {
      this.synth.triggerHitAndHold(
        time,
        kit,
        chordBar.voicing,
        boomGain,
        chickGain,
        vibeGain,
      )
      boomPulse = Math.max(boomPulse, 1.0)
      chickPulse = Math.max(chickPulse, 0.9)
    }

    // Drums & percussion
    if (!directive.muteDrums) {
      const kickVel = pattern.kick[stepInBar] ?? 0
      if (kickVel > 0 && boomGain > 0) {
        const finalVel = Math.min(1, kickVel * (0.85 + energy * 0.2) * directive.energyBoost)
        this.synth.triggerKick(time, finalVel, kit, boomGain)
        boomPulse = Math.max(boomPulse, finalVel)
        if (stepInBar === 0 || stepInBar === 8) {
          this.synth.duckPad(time, kit.padDuckDepth * (0.65 + energy * 0.35), stepDur * 2.8)
        }
      }

      const subVel = pattern.sub?.[stepInBar] ?? 0
      if (subVel > 0 && boomGain > 0) {
        this.synth.triggerSub(
          time,
          Math.min(1, subVel * directive.energyBoost),
          kit,
          boomGain,
        )
        boomPulse = Math.max(boomPulse, subVel * 0.7)
      }

      const rimVel = pattern.rim?.[stepInBar] ?? 0
      if (rimVel > 0 && chickGain > 0) {
        const finalVel = Math.min(1, rimVel * tresilloBoost * energyVelocity)
        this.synth.triggerRim(time, finalVel, kit, chickGain)
        chickPulse = Math.max(chickPulse, finalVel)
      }

      const clapVel = pattern.clap?.[stepInBar] ?? 0
      if (clapVel > 0 && chickGain > 0 && energy >= 0.12) {
        const finalVel = Math.min(1, clapVel * clapEnergy)
        this.synth.triggerClap(time, finalVel, kit, chickGain)
        chickPulse = Math.max(chickPulse, finalVel * 0.85)
      }

      const snareVel = pattern.snare?.[stepInBar] ?? 0
      if (snareVel > 0 && chickGain > 0 && (snareVel >= 0.4 || energy >= 0.4)) {
        const finalVel = Math.min(1, snareVel * energyVelocity)
        this.synth.triggerSnare(time, finalVel, kit, chickGain)
        chickPulse = Math.max(chickPulse, finalVel * 0.8)
      }

      const hatClosedVel = pattern.hatClosed?.[stepInBar] ?? 0
      if (
        hatClosedVel > 0 &&
        chickGain > 0 &&
        (hatClosedVel >= 0.38 || energy >= 0.35)
      ) {
        const finalVel = Math.min(1, hatClosedVel * tresilloBoost * energyVelocity)
        this.synth.triggerHatClosed(time, finalVel, kit, chickGain)
        chickPulse = Math.max(chickPulse, finalVel * 0.55)
      }

      const hatOpenVel = pattern.hatOpen?.[stepInBar] ?? 0
      if (hatOpenVel > 0 && chickGain > 0 && energy >= 0.45) {
        const finalVel = Math.min(1, hatOpenVel * energyVelocity)
        this.synth.triggerHatOpen(time, finalVel, kit, chickGain)
        chickPulse = Math.max(chickPulse, finalVel * 0.65)
      }

      const shakerVel = pattern.shaker?.[stepInBar] ?? 0
      if (
        shakerVel > 0 &&
        chickGain > 0 &&
        (shakerVel >= 0.28 || energy >= 0.42)
      ) {
        const finalVel = Math.min(1, shakerVel * energyVelocity)
        this.synth.triggerShaker(time, finalVel, kit, chickGain)
      }

      const guiraVel = pattern.guira?.[stepInBar] ?? 0
      if (guiraVel > 0 && chickGain > 0) {
        const finalVel = Math.min(1, guiraVel * tresilloBoost * energyVelocity)
        this.synth.triggerGuira(
          time,
          finalVel,
          kit,
          chickGain,
          GUIRA_LONG_STEPS.has(stepInBar),
        )
        chickPulse = Math.max(chickPulse, finalVel * 0.6)
      }

      if (directive.fillHit === 'snare-build' && chickGain > 0) {
        this.synth.triggerSnare(time, directive.fillVelocity, kit, chickGain)
        this.synth.triggerRim(time, directive.fillVelocity * 0.75, kit, chickGain)
        chickPulse = Math.max(chickPulse, directive.fillVelocity)
      }
    }

    // Bass voice
    if (!directive.muteBass && bassGain > 0) {
      const bassVel = pattern.bass?.[stepInBar] ?? 0
      if (bassVel > 0) {
        const semitoneOffset = pattern.bassNotes?.[stepInBar] ?? 0
        const midiNote = chordBar.bassRoot + semitoneOffset
        const holdSteps = this.stepsUntilNextHit(pattern.bass, stepInBar)
        const durationSec = Math.max(stepDur * 1.1, holdSteps * stepDur * 0.94)
        this.synth.triggerBass(
          time,
          Math.min(1, bassVel * directive.energyBoost),
          midiNote,
          durationSec,
          kit,
          bassGain,
        )
        if (stepInBar === 0 || stepInBar === 8) {
          boomPulse = Math.max(boomPulse, bassVel * 0.6)
        }
      }
    }

    // Chord / Vibe voice
    if (!directive.muteChord && vibeGain > 0) {
      const chordVel = pattern.chord?.[stepInBar] ?? 0
      // During breath break, always let a warm pad swell on step 0 even if pattern had no step-0 chord
      const shouldPlayBreathPad = directive.openPadFilter && stepInBar === 0
      if (chordVel > 0 || shouldPlayBreathPad) {
        const vel = shouldPlayBreathPad ? Math.max(chordVel, 0.92) : chordVel
        const holdSteps = shouldPlayBreathPad
          ? 8
          : this.stepsUntilNextHit(pattern.chord, stepInBar)
        const durationSec = Math.max(stepDur * 1.5, holdSteps * stepDur * 0.98)
        this.synth.triggerChord(
          time,
          vel,
          chordBar.voicing,
          durationSec,
          kit,
          vibeGain,
          energy,
          directive.openPadFilter,
          directive.warmHalfTimeFilter,
        )
      }
    }

    // Count cue woodblock/clave
    const countingMode = resolveCountingMode(style, this.settings.countingModeId)
    const isAccent = countingMode.accentSteps.includes(stepInBar)
    const isChick = countingMode.chickSteps.includes(stepInBar)

    if (cueGain > 0 && this.settings.cueMode !== 'off') {
      if (this.settings.cueMode === 'downbeat' && stepInBar === 0) {
        this.synth.triggerCue(time, 'downbeat', cueGain)
      } else if (this.settings.cueMode === 'full') {
        if (isAccent) {
          this.synth.triggerCue(time, 'downbeat', cueGain)
        } else if (isChick) {
          this.synth.triggerCue(time, 'chick', cueGain)
        }
      }
    }

    const danceCountInBar = Math.floor(stepInBar / 2) + 1
    const danceCountInPhrase =
      directive.barInPhrase * style.meter.danceCountsPerBar + danceCountInBar

    const telemetry: PlaybackTelemetry = {
      isPlaying: true,
      stepInBar,
      barInPhrase: directive.barInPhrase,
      phraseBars: directive.phraseBars,
      danceCountInPhrase,
      danceCountInBar,
      activeLabel: countingMode.stepLabels[stepInBar] ?? '',
      stepKind: isAccent ? 'boom' : isChick ? 'chick' : 'rest',
      phase: directive.phase,
      activeEvent: directive.activeEvent,
      countsUntilEvent: directive.countsUntilEvent,
      queuedTrigger: directive.queuedTrigger,
      pulseBoom: boomPulse,
      pulseChick: chickPulse,
      currentBpm: this.currentBpm,
      totalBars: directive.totalBars,
      stepProgress: 0,
      upcomingPhraseEvent: directive.upcomingPhraseEvent,
      manualRemainingBars: directive.manualRemainingBars,
    }

    this.telemetryQueue.push({
      time,
      stepDur,
      telemetry,
      boomStrength: boomPulse,
      chickStrength: chickPulse,
    })

    // Prevent unbounded growth if tab is backgrounded without UI reading telemetry
    if (this.telemetryQueue.length > 64) {
      this.telemetryQueue.splice(0, this.telemetryQueue.length - 64)
    }

    this.nextStepTime = baseTime + stepDur
  }

  private stepsUntilNextHit(
    track: readonly number[] | undefined,
    currentStep: number,
  ): number {
    if (!track) return 4
    for (let offset = 1; offset <= 8; offset += 1) {
      const idx = (currentStep + offset) % 16
      if ((track[idx] ?? 0) > 0) {
        return offset
      }
    }
    return 8
  }
}

export const grooveEngine = new GrooveEngine()
