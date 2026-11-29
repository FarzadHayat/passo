import { useState } from 'react'
import { DANCE_FAMILIES, getStylesByFamily } from '../styles/registry'
import { useTrainerStore } from '../store/useTrainerStore'
import type { DanceFamilyId } from '../types/music'

export interface StylePickerProps {
  compact?: boolean
}

export function StylePicker({ compact = false }: StylePickerProps) {
  const styleId = useTrainerStore((s) => s.styleId)
  const selectStyle = useTrainerStore((s) => s.selectStyle)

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

      <div className="style-strip__grid" data-tour-target="styles" role="group" aria-label="Groove style">
        {styles.map((style) => {
          const isSelected = style.id === styleId
          return (
            <button
              key={style.id}
              type="button"
              className="style-pill"
              aria-pressed={isSelected}
              aria-label={`${style.name}, ${style.tempo.defaultBpm} BPM`}
              onClick={() => selectStyle(style.id)}
            >
              <span className="style-pill__name">{style.shortName}</span>
              <span className="style-pill__bpm">{style.tempo.defaultBpm}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
