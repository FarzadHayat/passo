import { useState } from 'react'
import { countTracksByStyle } from '../library/mixPlan'
import type { TrackStyleId } from '../library/types'
import { useLibraryStore } from '../library/useLibraryStore'
import { DANCE_FAMILIES, getStylesByFamily } from '../styles/registry'
import { useTrainerStore } from '../store/useTrainerStore'
import type { DanceFamilyId } from '../types/music'

export interface StylePickerProps {
  compact?: boolean
}

export function StylePicker({ compact = false }: StylePickerProps) {
  const styleId = useTrainerStore((s) => s.styleId)
  const selectStyle = useTrainerStore((s) => s.selectStyle)
  const isMusic = useTrainerStore((s) => s.source === 'music')
  const tracks = useLibraryStore((s) => s.tracks)
  const trackCounts = isMusic ? countTracksByStyle(tracks) : null

  const availableFamilies = DANCE_FAMILIES.filter((family) => family.available)
  const [activeFamily, setActiveFamily] = useState<DanceFamilyId>(
    availableFamilies[0]?.id ?? 'zouk-lambada',
  )

  const styles = getStylesByFamily(activeFamily)

  return (
    <div
      className={compact ? 'style-strip style-strip--compact' : 'style-strip'}
      aria-label="Groove styles"
    >
      {availableFamilies.length > 1 && (
        <div className="family-bar" role="group" aria-label="Dance family">
          {availableFamilies.map((family) => (
            <button
              key={family.id}
              type="button"
              className="family-chip"
              aria-pressed={family.id === activeFamily}
              onClick={() => setActiveFamily(family.id)}
            >
              {family.name}
            </button>
          ))}
        </div>
      )}

      <div className="style-strip__grid" role="group" aria-label="Groove style">
        {styles.map((style) => {
          const isSelected = style.id === styleId
          const count = trackCounts ? (trackCounts[style.id as TrackStyleId] ?? 0) : null
          return (
            <button
              key={style.id}
              type="button"
              className="style-pill"
              aria-pressed={isSelected}
              aria-label={
                count === null
                  ? `${style.name}, ${style.tempo.defaultBpm} BPM`
                  : `${style.name}, ${count} ${count === 1 ? 'track' : 'tracks'}`
              }
              data-empty={count === 0 ? 'true' : 'false'}
              onClick={() => selectStyle(style.id)}
            >
              <span className="style-pill__name">{style.shortName}</span>
              <span className="style-pill__bpm">
                {count === null ? style.tempo.defaultBpm : `${count} ♪`}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
