/**
 * Core domain types for Passo.
 * Architected so any partner dance family (Zouk/Lambada now; Bachata, Salsa,
 * Kizomba, West Coast Swing later) plugs in declaratively with zero engine changes.
 */

export type DanceFamilyId = 'zouk-lambada' | 'bachata' | 'salsa' | 'kizomba' | 'wcs'

export type LayerId = 'boom' | 'chick' | 'bass' | 'vibe' | 'cue'

export type InstrumentVoice =
  | 'kick'
  | 'sub'
  | 'rim'
  | 'snare'
  | 'clap'
  | 'hatClosed'
  | 'hatOpen'
  | 'shaker'
  | 'guira'
  | 'bass'
  | 'chord'

export type PhraseFrequency = 'off' | '16' | '32' | 'surprise'

export type BreakStyle =
  | 'hard-drop'
  | 'hesitation'
  | 'breath'
  | 'hit-and-hold'
  | 'half-time'
  | 'random'

export type ResolvedBreakStyle = Exclude<BreakStyle, 'random'>

export type CueMode = 'off' | 'downbeat' | 'full'

export type SectionPhase =
  | 'groove'
  | 'lift'
  | 'build'
  | 'break'
  | 'drop'
  | 'half-time'

/**
 * 16 steps = 1 bar of 4/4 at kick pulse.
 * In Zouk/Lambada: 1 bar = 4 kick beats = 2 boom-chick-chick cycles = 8 dance counts.
 * Velocity per step: 0 = rest, >0..1 = relative velocity.
 */
export type StepTrack = readonly number[]

export interface PatternGrid {
  kick: StepTrack
  sub?: StepTrack
  rim?: StepTrack
  snare?: StepTrack
  clap?: StepTrack
  hatClosed?: StepTrack
  hatOpen?: StepTrack
  shaker?: StepTrack
  guira?: StepTrack
  bass?: StepTrack
  /** Chord trigger steps (velocity > 0 triggers current bar's chord voicing). */
  chord?: StepTrack
  /** Optional MIDI root offsets per step for bassline movement (semitones from bar root). */
  bassNotes?: readonly (number | null)[]
}

export interface SoundKitProfile {
  id: string
  /** Kick fundamental frequency in Hz (e.g. 56-59 Hz). */
  kickFreqHz: number
  /** Kick pitch envelope start frequency in Hz. */
  kickPitchStartHz: number
  /** Kick decay time in seconds (~0.08-0.16s). */
  kickDecaySec: number
  /** Sub sustain tail in seconds (longer for slow Zouk 808s, tighter for Lambada). */
  subTailSec: number
  /** Rimshot center frequency in Hz (750-1100 Hz tonal woody ping). */
  rimFreqHz: number
  /** Snare/clap warmth cutoff in Hz. */
  clapCutoffHz: number
  /** High percussion bandpass center in Hz (6300-6650 Hz). */
  hatCenterHz: number
  /** High percussion brightness rolloff in Hz. */
  hatRolloffHz: number
  /** Base chord pad lowpass cutoff in Hz (900-1400 Hz). */
  padCutoffHz: number
  /** Sidechain duck depth on downbeats (0..0.85). */
  padDuckDepth: number
  /** Bass timbre: warm sub-sine vs plucked low-mid tropical bass. */
  bassCharacter: 'sub-808' | 'warm-synth' | 'tropical-pluck' | 'rhodes-sub'
  /** Harmonic voicing timbre. */
  vibeCharacter: 'lush-pad' | 'rhodes' | 'bright-stab' | 'airy-keys'
}

export interface CountingMode {
  id: string
  label: string
  /** Short syllables/numbers mapped to 16-step indices (0..15) for one 8-count bar. */
  stepLabels: Partial<Record<number, string>>
  /** Primary weight-change steps highlighted with strong visual pulse. */
  accentSteps: readonly number[]
  /** Secondary "chick" syncopation steps highlighted with secondary color. */
  chickSteps: readonly number[]
}

export interface ChordBar {
  /** MIDI root note for bass (e.g. 33 = A1, 36 = C2). */
  bassRoot: number
  /** MIDI notes for chord pad/keys (e.g. [57, 60, 64, 67]). */
  voicing: readonly number[]
}

export interface DanceStyleDefinition {
  id: string
  family: DanceFamilyId
  name: string
  shortName: string
  /** Crisp 2-4 word groove feel badge (not marketing prose). */
  character: string
  meter: {
    beatsPerBar: number
    stepsPerBar: number
    /** Dance counts per 1 musical bar (8 for Zouk/Lambada at kick-pulse BPM). */
    danceCountsPerBar: number
    /** Default phrase length in bars (4 bars = 32 dance counts). */
    defaultPhraseBars: 2 | 4
  }
  tempo: {
    defaultBpm: number
    minBpm: number
    maxBpm: number
    sweetSpot: readonly [number, number]
    /** Multiplier for DJ/double-time display (2 for Zouk/Lambada). */
    doubleTimeMultiplier: number
  }
  defaults: {
    energy: number // 0..1
    bounce: number // 0..1 (controls swing + tresillo accent depth)
    countingModeId: string
    phraseFrequency: PhraseFrequency
    breakStyle: BreakStyle
  }
  countingModes: readonly CountingMode[]
  kit: SoundKitProfile
  /** 4-bar chord progression (loops cleanly across 16 and 32 counts). */
  progression: readonly ChordBar[]
  patterns: {
    base: PatternGrid
    lift: PatternGrid
    halfTime: PatternGrid
  }
}

export interface DanceFamilyMeta {
  id: DanceFamilyId
  name: string
  available: boolean
}

export interface LayerMixState {
  boom: { level: number; muted: boolean }
  chick: { level: number; muted: boolean }
  bass: { level: number; muted: boolean }
  vibe: { level: number; muted: boolean }
  cue: { level: number; muted: boolean }
}

export interface TempoRampConfig {
  enabled: boolean
  stepBpm: number // e.g. +2 BPM
  everyPhrases: number // e.g. every 1 phrase (32 counts)
  maxBpm: number
}

export interface TrainerSettings {
  styleId: string
  bpm: number
  showDoubleTime: boolean
  energy: number // 0..1
  bounce: number // 0..1
  phraseFrequency: PhraseFrequency
  breakStyle: BreakStyle
  countingModeId: string
  cueMode: CueMode
  mix: LayerMixState
  tempoRamp: TempoRampConfig
  masterVolume: number // 0..1
}

export type ManualTriggerKind = 'break' | 'drop' | 'half-time'

/**
 * Snapshot emitted by the audio engine for 60fps visual rendering.
 * Never drives React state on every animation frame unless values change,
 * or read directly via a ref/canvas/subscription for buttery timing.
 */
export interface PlaybackTelemetry {
  isPlaying: boolean
  /** Current 16th-note step in bar (0..15). */
  stepInBar: number
  /** Current bar within phrase (0..phraseBars-1). */
  barInPhrase: number
  /** Total bars in active phrase (2 = 16 counts, 4 = 32 counts). */
  phraseBars: number
  /** Current dance count within phrase (1..16 or 1..32). */
  danceCountInPhrase: number
  /** Current dance count within 8-count bar (1..8). */
  danceCountInBar: number
  /** Active display syllable/number from current counting mode. */
  activeLabel: string
  /** Whether current step is a primary Boom accent, Chick accent, or neutral. */
  stepKind: 'boom' | 'chick' | 'rest'
  /** Current musical section phase. */
  phase: SectionPhase
  /** Active or upcoming break style when building/breaking. */
  activeEvent: ResolvedBreakStyle | null
  /** Countdown in dance counts until next break/drop event (null if > 8 counts away or off). */
  countsUntilEvent: number | null
  /** Queued manual trigger waiting for next bar boundary. */
  queuedTrigger: ManualTriggerKind | null
  /** Instantaneous normalized energy envelopes (0..1) for reactive visuals. */
  pulseBoom: number
  pulseChick: number
  /** Current effective BPM (may differ during Tempo Ramp). */
  currentBpm: number
  /** Monotonic bar counter since playback started (for continuous beatgrid scrolling). */
  totalBars: number
  /** Normalized progress (0..1) within the active 16th-note step. */
  stepProgress: number
  /** Planned event for the next phrase arrival, used to preview upcoming breaks/drops. */
  upcomingPhraseEvent: ResolvedBreakStyle | null
  /** Remaining bars for an active manual override (e.g. 2-bar half-time). */
  manualRemainingBars: number
}
