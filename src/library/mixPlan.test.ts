import { describe, expect, it } from 'vitest'
import {
  canBeatMatch,
  countPosition,
  loudnessTrim,
  nextPhraseIndex,
  phaseErrorBeats,
  phraseTime,
  pickNextTrack,
  planMixOutIndex,
  tracksForStyle,
} from './mixPlan'
import type { LibraryTrack, TrackAnalysis } from './types'

function analysis(patch: Partial<TrackAnalysis> = {}): TrackAnalysis {
  return {
    version: 1,
    durationSec: 240,
    bpm: 80,
    firstBeatSec: 0.25,
    phraseStartSec: 0.25,
    confidence: 0.9,
    loudnessDb: -16,
    phraseEnergy: [0.3, 1, 1, 1, 1, 1, 1, 1, 1, 0.9, 0.7, 0.4, 0.2, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1],
    style: 'social-zouk',
    styleConfidence: 0.8,
    ...patch,
  }
}

function track(id: string, patch: Partial<LibraryTrack> = {}): LibraryTrack {
  return {
    id,
    title: id,
    artist: '',
    fileName: `${id}.mp3`,
    sizeBytes: 1,
    addedAt: 0,
    analysis: analysis(),
    styleOverride: null,
    error: null,
    ...patch,
  }
}

describe('countPosition', () => {
  const a = analysis({ bpm: 60, phraseStartSec: 1 })

  it('puts the phrase anchor on count 1 of bar 1', () => {
    expect(countPosition(a, 1)).toMatchObject({
      stepInBar: 0,
      barInPhrase: 0,
      danceCountInBar: 1,
      danceCountInPhrase: 1,
    })
  })

  it('maps one kick beat to two dance counts', () => {
    // 60 BPM: one beat per second. Beat 1 after anchor = count 3.
    expect(countPosition(a, 2).danceCountInBar).toBe(3)
    // 4 beats = one 8-count bar.
    expect(countPosition(a, 5)).toMatchObject({ barInPhrase: 1, danceCountInPhrase: 9 })
    // 16 beats = full 32-count phrase, back to 1.
    expect(countPosition(a, 17)).toMatchObject({ barInPhrase: 0, danceCountInPhrase: 1 })
  })

  it('wraps cleanly before the phrase anchor', () => {
    expect(countPosition(a, 0)).toMatchObject({ barInPhrase: 3, danceCountInBar: 7 })
  })
})

describe('phrase timing', () => {
  const a = analysis({ bpm: 60, phraseStartSec: 2 })

  it('finds the next phrase start with a minimum lead', () => {
    expect(phraseTime(a, 1)).toBe(18)
    expect(nextPhraseIndex(a, 2)).toBe(0)
    expect(nextPhraseIndex(a, 3)).toBe(1)
    expect(nextPhraseIndex(a, 15, 4)).toBe(2)
  })

  it('mixes out where the outro starts', () => {
    // bpm 80 => 12 s phrases; last strong (>= 0.6) phrase is index 10.
    expect(planMixOutIndex(analysis())).toBe(11)
  })

  it('falls back to the last phrase that leaves room for a blend', () => {
    const flat = analysis({ durationSec: 60, phraseEnergy: [1, 1, 1, 1, 1] })
    // Phrases start at 0.25, 12.25, 24.25, 36.25; 36.25 + 12 <= 60, 48.25 + 12 > 60.
    expect(planMixOutIndex(flat)).toBe(3)
  })
})

describe('phaseErrorBeats', () => {
  it('is zero when both decks sit on the same beat phase', () => {
    const out = analysis({ bpm: 80, phraseStartSec: 0.5 })
    const inc = analysis({ bpm: 80, phraseStartSec: 3 })
    expect(phaseErrorBeats(out, 0.5 + 0.75 * 4, inc, 3)).toBeCloseTo(0)
  })

  it('reports a small lead as positive', () => {
    const out = analysis({ bpm: 60, phraseStartSec: 0 })
    const inc = analysis({ bpm: 60, phraseStartSec: 0 })
    expect(phaseErrorBeats(out, 10, inc, 10.1)).toBeCloseTo(0.1)
    expect(phaseErrorBeats(out, 10, inc, 9.9)).toBeCloseTo(-0.1)
  })
})

describe('matching and gain', () => {
  it('only beat-matches confident, nearby tempos', () => {
    expect(canBeatMatch(analysis({ bpm: 80 }), analysis({ bpm: 88 }))).toBe(true)
    expect(canBeatMatch(analysis({ bpm: 65 }), analysis({ bpm: 100 }))).toBe(false)
    expect(canBeatMatch(analysis(), analysis({ confidence: 0.2 }))).toBe(false)
  })

  it('trims loud tracks down and quiet ones up, within limits', () => {
    expect(loudnessTrim(analysis({ loudnessDb: -10 }))).toBeCloseTo(10 ** (-6 / 20))
    expect(loudnessTrim(analysis({ loudnessDb: -40 }))).toBeCloseTo(10 ** (9 / 20))
  })
})

describe('track selection', () => {
  it('keeps only analysed tracks of the chosen style', () => {
    const tracks = [
      track('a'),
      track('b', { styleOverride: 'cabo-lambada' }),
      track('c', { analysis: null }),
      track('d', { error: 'bad file' }),
    ]
    expect(tracksForStyle(tracks, 'social-zouk').map((t) => t.id)).toEqual(['a'])
    expect(tracksForStyle(tracks, 'cabo-lambada').map((t) => t.id)).toEqual(['b'])
  })

  it('prefers unplayed tracks and never repeats the current one', () => {
    const tracks = [track('a'), track('b'), track('c')]
    expect(pickNextTrack(tracks, ['a', 'b'], 'b', () => 0)?.id).toBe('c')
    expect(pickNextTrack(tracks, ['a', 'b', 'c'], 'c', () => 0)?.id).toBe('a')
    expect(pickNextTrack([track('a')], ['a'], 'a')?.id).toBe('a')
    expect(pickNextTrack([], [], null)).toBeNull()
  })
})
