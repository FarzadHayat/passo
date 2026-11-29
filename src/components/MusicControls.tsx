import { MAX_RATE, MIN_RATE } from '../library/mixPlan'
import { filterTracks } from '../library/musicFilter'
import { useLibraryStore } from '../library/useLibraryStore'
import { useTrainerStore } from '../store/useTrainerStore'
import { BarFader } from './BarFader'
import { MatchCount } from './MusicFilters'
import { RangeSlider } from './RangeSlider'

export function formatRate(rate: number): string {
  const pct = Math.round((rate - 1) * 100)
  return `${pct > 0 ? '+' : ''}${pct}%`
}

/** Tempo and library controls shown in place of the groove options in My Music. */
export function MusicControls({ compact = false }: { compact?: boolean }) {
  const musicRate = useTrainerStore((s) => s.musicRate)
  const setMusicRate = useTrainerStore((s) => s.setMusicRate)
  const nudgeBpm = useTrainerStore((s) => s.nudgeBpm)
  const tracks = useLibraryStore((s) => s.tracks)
  const musicFilter = useTrainerStore((s) => s.musicFilter)
  const trackCount = tracks.length
  const setDialogOpen = useLibraryStore((s) => s.setDialogOpen)

  const pct = Math.round((musicRate - 1) * 100)
  const minPct = Math.round((MIN_RATE - 1) * 100)
  const maxPct = Math.round((MAX_RATE - 1) * 100)
  const valueText = pct === 0 ? 'Original speed' : `${formatRate(musicRate)} speed`
  const onPct = (value: number) => setMusicRate(1 + value / 100)

  const libraryButton = (
    <button
      type="button"
      className="pill-toggle music-library-btn"
      data-tour-target="library"
      data-empty={trackCount === 0 ? 'true' : 'false'}
      onClick={() => setDialogOpen(true)}
    >
      {trackCount === 0 ? 'Add music' : `My Music · ${trackCount}`}
    </button>
  )

  if (compact) {
    return (
      <>
        <div className="mobile-tempo-row" data-tour-target="tempo" role="group" aria-label="Speed controls">
          <button
            type="button"
            className="mobile-step-btn"
            onClick={() => nudgeBpm(-1)}
            aria-label="Slow down by 1%"
          >
            -1
          </button>
          <BarFader
            label="Speed"
            value={pct}
            min={minPct}
            max={maxPct}
            step={1}
            valueDisplay={formatRate(musicRate)}
            valueText={valueText}
            accent="boom"
            onChange={onPct}
          />
          <button
            type="button"
            className="mobile-step-btn"
            onClick={() => nudgeBpm(1)}
            aria-label="Speed up by 1%"
          >
            +1
          </button>
        </div>
        <div className="mobile-ramp-row music-row">
          {libraryButton}
          {trackCount > 0 && <MatchCount count={filterTracks(tracks, musicFilter).length} />}
        </div>
      </>
    )
  }

  return (
    <div className="tempo-block">
      <div data-tour-target="tempo">
        <RangeSlider
          label="Speed"
          value={pct}
          min={minPct}
          max={maxPct}
          step={1}
          valueText={valueText}
          accent="boom"
          onChange={onPct}
        />
      </div>
      <div className="ramp-bar music-row">{libraryButton}</div>
    </div>
  )
}
