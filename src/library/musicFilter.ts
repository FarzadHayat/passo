import { isPlayable } from './mixPlan'
import type { LibraryTrack, TrackAnalysis } from './types'

export type TempoBand = 'slow' | 'medium' | 'fast'
export type EnergyBand = 'chill' | 'groove' | 'hype'

export interface MusicFilter {
  /** Crate name, or null for every song. */
  crate: string | null
  tempo: TempoBand | 'any'
  energy: EnergyBand | 'any'
}

export const ANY_FILTER: MusicFilter = { crate: null, tempo: 'any', energy: 'any' }

/**
 * Band edges split the dancer's own library into thirds, so "slow" means slow
 * for their music, whether that is 65 BPM Zouk or 88 BPM Lambada.
 */
export interface LibraryBands {
  tempo: [number, number]
  energy: [number, number]
}

function thirds(values: number[]): [number, number] {
  if (values.length === 0) return [Infinity, Infinity]
  const sorted = [...values].sort((a, b) => a - b)
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0
  return [at(1 / 3), at(2 / 3)]
}

export function libraryBands(tracks: readonly LibraryTrack[]): LibraryBands {
  const analysed = tracks.filter(isPlayable).map((t) => t.analysis)
  return {
    tempo: thirds(analysed.map((a) => a.bpm)),
    energy: thirds(analysed.map((a) => a.energy ?? 0.5)),
  }
}

function band<T>(value: number, [low, high]: [number, number], names: [T, T, T]): T {
  if (value < low) return names[0]
  if (value < high) return names[1]
  return names[2]
}

export function tempoBand(analysis: TrackAnalysis, bands: LibraryBands): TempoBand {
  return band(analysis.bpm, bands.tempo, ['slow', 'medium', 'fast'])
}

export function energyBand(analysis: TrackAnalysis, bands: LibraryBands): EnergyBand {
  return band(analysis.energy ?? 0.5, bands.energy, ['chill', 'groove', 'hype'])
}

export function matchesFilter(track: LibraryTrack, filter: MusicFilter, bands: LibraryBands): boolean {
  if (!isPlayable(track)) return false
  if (filter.crate !== null && track.crate !== filter.crate) return false
  if (filter.tempo !== 'any' && tempoBand(track.analysis, bands) !== filter.tempo) return false
  if (filter.energy !== 'any' && energyBand(track.analysis, bands) !== filter.energy) return false
  return true
}

export function filterTracks(tracks: readonly LibraryTrack[], filter: MusicFilter): LibraryTrack[] {
  const bands = libraryBands(tracks)
  return tracks.filter((track) => matchesFilter(track, filter, bands))
}

/** Crate names in the library, alphabetical. */
export function crateNames(tracks: readonly LibraryTrack[]): string[] {
  const names = new Set<string>()
  for (const track of tracks) if (track.crate) names.add(track.crate)
  return [...names].sort((a, b) => a.localeCompare(b))
}

/** The folder a picked file sits in, used as its starting crate. */
export function crateFromPath(relativePath: string): string | null {
  const parts = relativePath.split('/').filter(Boolean)
  return parts.length >= 2 ? (parts[parts.length - 2] ?? null) : null
}
