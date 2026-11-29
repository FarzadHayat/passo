/**
 * My Music: tracks the dancer adds from their own device.
 * Audio never leaves the device. Analysis runs locally.
 */

/** One of the groove style ids in `src/styles/zoukLambada.ts`. */
export type TrackStyleId =
  | 'lyrical-flow'
  | 'club-zouk'
  | 'social-zouk'
  | 'urban-rnb'
  | 'cabo-lambada'
  | 'classic-lambada'

export interface TrackAnalysis {
  /** Analysis algorithm version, so old results can be redone after upgrades. */
  version: number
  durationSec: number
  /**
   * Kick-pulse BPM (the Zouk/Lambada convention used by the style registry:
   * one 4-count "boom-chick-chick" basic = 2 beats). Typical range 60-125.
   */
  bpm: number
  /** Time (s) of the first beat on the grid, 0 <= firstBeatSec < 60/bpm. */
  firstBeatSec: number
  /**
   * Time (s) of the earliest beat that starts a 32-count phrase
   * (16 beats = 4 bars at kick-pulse BPM). Always on the beat grid.
   */
  phraseStartSec: number
  /** 0..1 confidence in bpm + grid. Low values mean "do not beat-match". */
  confidence: number
  /** Integrated loudness estimate in dB (RMS-based), for gain matching. */
  loudnessDb: number
  /**
   * Normalized energy (0..1, relative to this track's loudest phrase) for each
   * 32-count phrase starting at phraseStartSec. Used to find intros and outros.
   */
  phraseEnergy: number[]
  /** Auto-detected style. */
  style: TrackStyleId
  /** 0..1 confidence in the style guess. */
  styleConfidence: number
  /** 0..1 dance energy (busy, loud, bright, fast = high). Compare across tracks by rank. */
  energy: number
}

export interface LibraryTrack {
  id: string
  title: string
  artist: string
  fileName: string
  sizeBytes: number
  /** SHA-256 of the audio, worked out only when another file has the same size. */
  contentHash?: string
  addedAt: number
  analysis: TrackAnalysis | null
  /** The dancer's own group for this song (starts as its folder name). */
  crate: string | null
  /** Set when analysis failed (unsupported or corrupt file). */
  error: string | null
}
