import { useState } from 'react'
import { DANCE_FAMILIES, getStylesByFamily } from '../styles/registry'
import { useTrainerStore } from '../store/useTrainerStore'
import type { DanceFamilyId } from '../types/music'

export function StylePicker() {
  const styleId = useTrainerStore((s) => s.styleId)
  const showDoubleTime = useTrainerStore((s) => s.showDoubleTime)
  const selectStyle = useTrainerStore((s) => s.selectStyle)

  const availableFamilies = DANCE_FAMILIES.filter((family) => family.available)
  const [activeFamily, setActiveFamily] = useState<DanceFamilyId>(
    availableFamilies[0]?.id ?? 'zouk-lambada',
  )

  const styles = getStylesByFamily(activeFamily)

  return (
    <section className="panel deck-panel" aria-labelledby="styles-heading">
      <div className="panel__head">
        <h2 id="styles-heading" className="panel__title">
          Groove Style
        </h2>

        <div className="family-bar" role="group" aria-label="Dance family">
          {availableFamilies.map((family) => {
            const isSelected = family.id === activeFamily
            return (
              <button
                key={family.id}
                type="button"
                className="family-chip"
                aria-pressed={isSelected}
                onClick={() => setActiveFamily(family.id)}
              >
                {family.name}
              </button>
            )
          })}
        </div>
      </div>

      <div className="style-grid" role="group" aria-label="Dance styles">
        {styles.map((style) => {
          const isSelected = style.id === styleId
          const mult = showDoubleTime ? style.tempo.doubleTimeMultiplier : 1
          const minSweet = style.tempo.sweetSpot[0] * mult
          const maxSweet = style.tempo.sweetSpot[1] * mult
          return (
            <button
              key={style.id}
              type="button"
              className="style-pad"
              aria-pressed={isSelected}
              onClick={() => selectStyle(style.id)}
            >
              <span className="style-pad__top">
                <span className="style-pad__name">{style.name}</span>
                <span className="style-pad__bpm">
                  {minSweet}-{maxSweet}
                </span>
              </span>
              <span className="style-pad__character">{style.character}</span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
