import { MAX_RATE, MIN_RATE } from '../library/mixPlan'
import { useLibraryStore } from '../library/useLibraryStore'
import { useTrainerStore } from '../store/useTrainerStore'
import { BarFader } from './BarFader'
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
  const trackCount = useLibraryStore((s) => s.tracks.length)
  const setDialogOpen = useLibraryStore((s) => s.setDialogOpen)

  const pct = Math.round((musicRate - 1) * 100)
  const minPct = Math.round((MIN_RATE - 1) * 100)
  const maxPct = Math.round((MAX_RATE - 1) * 100)
  const valueText = pct === 0 ? 'Original tempo' : `${formatRate(musicRate)} tempo`
  const onPct = (value: number) => setMusicRate(1 + value / 100)

  const libraryButton = (
    <button
      type="button"
      className="pill-toggle music-library-btn"
      data-empty={trackCount === 0 ? 'true' : 'false'}
      onClick={() => setDialogOpen(true)}
    >
      {trackCount === 0 ? 'Add music' : `My Music · ${trackCount}`}
    </button>
  )

  if (compact) {
    return (
      <>
        <div className="mobile-tempo-row" role="group" aria-label="Tempo controls">
          <button
            type="button"
            className="mobile-step-btn"
            onClick={() => nudgeBpm(-1)}
            aria-label="Slow down by 1%"
          >
            -1
          </button>
          <BarFader
            label="Tempo"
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
        <div className="mobile-ramp-row music-row">{libraryButton}</div>
      </>
    )
  }

  return (
    <div className="tempo-block">
      <RangeSlider
        label="Tempo"
        value={pct}
        min={minPct}
        max={maxPct}
        step={1}
        valueText={valueText}
        accent="boom"
        onChange={onPct}
      />
      <div className="ramp-bar music-row">{libraryButton}</div>
    </div>
  )
}
