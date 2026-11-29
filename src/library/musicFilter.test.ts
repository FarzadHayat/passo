import { describe, expect, it } from 'vitest'
import { crateFromPath, crateNames, filterTracks, libraryBands } from './musicFilter'
import type { LibraryTrack, TrackAnalysis } from './types'

function track(id: string, bpm: number, energy: number, crate: string | null = null): LibraryTrack {
  const analysis: TrackAnalysis = {
    version: 2,
    durationSec: 200,
    bpm,
    firstBeatSec: 0,
    phraseStartSec: 0,
    confidence: 0.9,
    loudnessDb: -12,
    phraseEnergy: [1],
    style: 'social-zouk',
    styleConfidence: 0.5,
    energy,
  }
  return { id, title: id, artist: '', fileName: id, sizeBytes: 1, addedAt: 0, analysis, crate, error: null }
}

const library = [
  track('s1', 66, 0.2, 'Zouk'),
  track('s2', 70, 0.8, 'Zouk'),
  track('m1', 80, 0.5, 'Zouk'),
  track('m2', 82, 0.3, 'Lambada'),
  track('f1', 88, 0.9, 'Lambada'),
  track('f2', 92, 0.6, 'Lambada'),
  { ...track('pending', 75, 0.5, 'Zouk'), analysis: null },
]

describe('libraryBands', () => {
  it('splits the analysed library into thirds', () => {
    expect(libraryBands(library).tempo).toEqual([80, 88])
  })
})

describe('filterTracks', () => {
  const ids = (filter: Parameters<typeof filterTracks>[1]) => filterTracks(library, filter).map((t) => t.id)

  it('filters by tempo relative to the library', () => {
    expect(ids({ crate: null, tempo: 'slow', energy: 'any' })).toEqual(['s1', 's2'])
    expect(ids({ crate: null, tempo: 'fast', energy: 'any' })).toEqual(['f1', 'f2'])
  })

  it('combines crate, tempo and energy, and skips unanalysed songs', () => {
    expect(ids({ crate: 'Zouk', tempo: 'any', energy: 'any' })).toEqual(['s1', 's2', 'm1'])
    expect(ids({ crate: 'Lambada', tempo: 'any', energy: 'hype' })).toEqual(['f1'])
    expect(ids({ crate: 'Zouk', tempo: 'slow', energy: 'chill' })).toEqual(['s1'])
  })
})

describe('crates', () => {
  it('uses the containing folder name', () => {
    expect(crateFromPath('FarzadLamba/Criola.mp3')).toBe('FarzadLamba')
    expect(crateFromPath('Music/DJLibrary/crates/Kizomba/a.mp3')).toBe('Kizomba')
    expect(crateFromPath('a.mp3')).toBeNull()
    expect(crateFromPath('')).toBeNull()
  })

  it('lists crate names once, sorted', () => {
    expect(crateNames(library)).toEqual(['Lambada', 'Zouk'])
  })
})
