import type { LibraryTrack, TrackAnalysis, TrackStyleId } from './types'
import { trackStyle } from './types'

/** 32 dance counts = 16 kick-pulse beats = 4 bars of 8 counts. */
export const BEATS_PER_PHRASE = 16
export const STEPS_PER_BEAT = 4
/** Browser time-stretch sounds clean within roughly this band. */
export const MIN_RATE = 0.8
export const MAX_RATE = 1.2
/** Below this, beat-matching would audibly drift, so blends just fade. */
export const MIN_MATCH_CONFIDENCE = 0.45
const TARGET_LOUDNESS_DB = -16
const MAX_TRIM_DB = 9

export function clampRate(rate: number): number {
  return Math.min(MAX_RATE, Math.max(MIN_RATE, rate))
}

export function beatDuration(analysis: TrackAnalysis): number {
  return 60 / analysis.bpm
}

export function phraseDuration(analysis: TrackAnalysis): number {
  return BEATS_PER_PHRASE * beatDuration(analysis)
}

/** Beats since the phrase anchor (can be negative before it). */
export function beatPosition(analysis: TrackAnalysis, timeSec: number): number {
  return (timeSec - analysis.phraseStartSec) / beatDuration(analysis)
}

/** Track time of the start of phrase `index` (index 0 = phraseStartSec). */
export function phraseTime(analysis: TrackAnalysis, index: number): number {
  return analysis.phraseStartSec + index * phraseDuration(analysis)
}

/** Index of the first phrase that starts at or after `timeSec` + `minLeadSec`. */
export function nextPhraseIndex(
  analysis: TrackAnalysis,
  timeSec: number,
  minLeadSec = 0,
): number {
  const pos = (timeSec + minLeadSec - analysis.phraseStartSec) / phraseDuration(analysis)
  return Math.ceil(pos - 1e-6) || 0
}

export interface CountPosition {
  stepInBar: number
  barInPhrase: number
  danceCountInBar: number
  danceCountInPhrase: number
  /** 0..1 progress through the current 16th step. */
  stepProgress: number
  /** Whole 8-count bars since the phrase anchor (monotonic, can be negative). */
  absoluteBar: number
}

/** Map a track time to Passo's dance-count grid (2 counts per kick beat). */
export function countPosition(analysis: TrackAnalysis, timeSec: number): CountPosition {
  const steps = beatPosition(analysis, timeSec) * STEPS_PER_BEAT
  const wholeSteps = Math.floor(steps)
  const stepsPerBar = STEPS_PER_BEAT * 4
  const absoluteBar = Math.floor(wholeSteps / stepsPerBar)
  const stepInBar = ((wholeSteps % stepsPerBar) + stepsPerBar) % stepsPerBar
  const barInPhrase = ((absoluteBar % 4) + 4) % 4
  const danceCountInBar = Math.floor(stepInBar / 2) + 1
  return {
    stepInBar,
    barInPhrase,
    danceCountInBar,
    danceCountInPhrase: barInPhrase * 8 + danceCountInBar,
    stepProgress: steps - wholeSteps,
    absoluteBar,
  }
}

/**
 * Where to start blending out of a track: the start of the outro (first
 * phrase after the last strong one), keeping one full phrase of audio for the
 * blend. Falls back to the last phrase that still fits.
 */
export function planMixOutIndex(analysis: TrackAnalysis): number {
  const phraseLen = phraseDuration(analysis)
  const fits = (index: number) => phraseTime(analysis, index) + phraseLen <= analysis.durationSec
  let lastFitting = 0
  while (fits(lastFitting + 1)) lastFitting += 1

  let lastStrong = -1
  analysis.phraseEnergy.forEach((energy, index) => {
    if (energy >= 0.6) lastStrong = index
  })
  const outroStart = lastStrong + 1
  if (outroStart >= 1 && outroStart <= lastFitting) return outroStart
  return Math.max(0, lastFitting)
}

/** Where to cue an incoming track: its first phrase "1", skipping silent lead-in. */
export function planCueTime(analysis: TrackAnalysis): number {
  return Math.max(0, analysis.phraseStartSec)
}

export function canBeatMatch(a: TrackAnalysis, b: TrackAnalysis): boolean {
  if (a.confidence < MIN_MATCH_CONFIDENCE || b.confidence < MIN_MATCH_CONFIDENCE) return false
  const ratio = a.bpm / b.bpm
  return ratio >= MIN_RATE && ratio <= MAX_RATE
}

/** Linear gain that brings a track to a shared loudness. */
export function loudnessTrim(analysis: TrackAnalysis): number {
  const db = Math.max(-MAX_TRIM_DB, Math.min(MAX_TRIM_DB, TARGET_LOUDNESS_DB - analysis.loudnessDb))
  return 10 ** (db / 20)
}

/**
 * Phase error of the incoming deck against the outgoing one, in beats,
 * wrapped to [-0.5, 0.5). Positive means incoming is ahead.
 */
export function phaseErrorBeats(
  outgoing: TrackAnalysis,
  outgoingTime: number,
  incoming: TrackAnalysis,
  incomingTime: number,
): number {
  const diff = beatPosition(incoming, incomingTime) - beatPosition(outgoing, outgoingTime)
  return diff - Math.round(diff)
}

export function isPlayable(track: LibraryTrack): track is LibraryTrack & { analysis: TrackAnalysis } {
  return track.analysis !== null && track.error === null
}

export function tracksForStyle(tracks: readonly LibraryTrack[], styleId: string): LibraryTrack[] {
  return tracks.filter((track) => isPlayable(track) && trackStyle(track) === styleId)
}

export function countTracksByStyle(tracks: readonly LibraryTrack[]): Partial<Record<TrackStyleId, number>> {
  const counts: Partial<Record<TrackStyleId, number>> = {}
  for (const track of tracks) {
    const style = isPlayable(track) ? trackStyle(track) : null
    if (style) counts[style] = (counts[style] ?? 0) + 1
  }
  return counts
}

/**
 * Pick the next track: unplayed tracks of the style first, in random order,
 * never the same track twice in a row when there is a choice.
 */
export function pickNextTrack(
  candidates: readonly LibraryTrack[],
  recentlyPlayed: readonly string[],
  currentId: string | null,
  random: () => number = Math.random,
): LibraryTrack | null {
  if (candidates.length === 0) return null
  const others = candidates.filter((track) => track.id !== currentId)
  const pool = others.length > 0 ? others : candidates
  const fresh = pool.filter((track) => !recentlyPlayed.includes(track.id))
  if (fresh.length > 0) return fresh[Math.floor(random() * fresh.length)] ?? null
  // Everything played: take the one played longest ago.
  let best: LibraryTrack | null = null
  let bestIndex = Infinity
  for (const track of pool) {
    const index = recentlyPlayed.lastIndexOf(track.id)
    if (index < bestIndex) {
      bestIndex = index
      best = track
    }
  }
  return best
}
