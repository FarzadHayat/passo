import { useId } from 'react'
import {
  crateNames,
  filterTracks,
  libraryBands,
  type EnergyBand,
  type MusicFilter,
  type TempoBand,
} from '../library/musicFilter'
import { useLibraryStore } from '../library/useLibraryStore'
import { useTrainerStore } from '../store/useTrainerStore'

const TEMPO_OPTIONS: readonly { value: TempoBand | 'any'; label: string }[] = [
  { value: 'any', label: 'Any' },
  { value: 'slow', label: 'Slow' },
  { value: 'medium', label: 'Medium' },
  { value: 'fast', label: 'Fast' },
]

const ENERGY_OPTIONS: readonly { value: EnergyBand | 'any'; label: string }[] = [
  { value: 'any', label: 'Any' },
  { value: 'chill', label: 'Chill' },
  { value: 'groove', label: 'Groove' },
  { value: 'hype', label: 'Hype' },
]

/** Above this many crates, chips get unwieldy and a dropdown takes over. */
const MAX_CRATE_CHIPS = 5

function tempoHint(value: TempoBand | 'any', [low, high]: [number, number]): string | null {
  if (!Number.isFinite(low)) return null
  if (value === 'slow') return `under ${Math.round(low)} BPM`
  if (value === 'medium') return `${Math.round(low)} to ${Math.round(high)} BPM`
  if (value === 'fast') return `${Math.round(high)} BPM and up`
  return null
}

/** Pick which of the dancer's songs play: crate, tempo and energy. */
export function MusicFilters({ compact = false }: { compact?: boolean }) {
  const filter = useTrainerStore((s) => s.musicFilter)
  const setMusicFilter = useTrainerStore((s) => s.setMusicFilter)
  const tracks = useLibraryStore((s) => s.tracks)
  const ids = useId()

  const crates = crateNames(tracks)
  const bands = libraryBands(tracks)
  const matching = filterTracks(tracks, filter).length
  const barClass = compact ? 'mobile-seg-bar music-seg-bar' : 'segmented-row music-seg-bar'
  const btnClass = compact ? 'mobile-seg-btn' : 'seg-btn'

  const segment = <T extends string>(
    key: 'tempo' | 'energy',
    label: string,
    options: readonly { value: T; label: string }[],
    hint: (value: T) => string | null,
  ) => (
    <div className="music-filter-row">
      <span className="music-filter-row__label" id={`${ids}-${key}`}>
        {label}
      </span>
      <div className={barClass} role="group" aria-labelledby={`${ids}-${key}`}>
        {options.map((option) => {
          const extra = hint(option.value)
          return (
            <button
              key={option.value}
              type="button"
              className={btnClass}
              aria-pressed={filter[key] === option.value}
              aria-label={extra ? `${option.label}, ${extra}` : undefined}
              title={extra ?? undefined}
              onClick={() => setMusicFilter({ [key]: option.value } as Partial<MusicFilter>)}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </div>
  )

  return (
    <div
      className={compact ? 'music-filters music-filters--compact' : 'music-filters'}
      data-tour-target="filters"
    >
      {crates.length > 0 && (
        <div className="music-filter-row">
          <span className="music-filter-row__label" id={`${ids}-crate`}>
            Crate
          </span>
          {crates.length > MAX_CRATE_CHIPS ? (
            <select
              className="music-crate-select"
              aria-labelledby={`${ids}-crate`}
              value={filter.crate ?? ''}
              onChange={(e) => setMusicFilter({ crate: e.currentTarget.value || null })}
            >
              <option value="">All crates</option>
              {crates.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          ) : (
            <div className="music-crate-chips" role="group" aria-labelledby={`${ids}-crate`}>
              {[null, ...crates].map((name) => (
                <button
                  key={name ?? ''}
                  type="button"
                  className={btnClass}
                  aria-pressed={filter.crate === name}
                  onClick={() => setMusicFilter({ crate: name })}
                >
                  {name ?? 'All'}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {segment('tempo', 'Tempo', TEMPO_OPTIONS, (v) => tempoHint(v, bands.tempo))}
      {segment('energy', 'Energy', ENERGY_OPTIONS, () => null)}

      {!compact && <MatchCount count={matching} />}
    </div>
  )
}

/** "12 songs": how many of the dancer's songs the filters let through. */
export function MatchCount({ count }: { count: number }) {
  return (
    <p className="music-filters__count" aria-live="polite">
      {count} {count === 1 ? 'song' : 'songs'}
    </p>
  )
}
