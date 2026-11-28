import { useEffect, useRef, useState } from 'react'
import { DANCE_FAMILIES, getStylesByFamily } from '../styles/registry'
import { useTrainerStore } from '../store/useTrainerStore'
import type { DanceFamilyId } from '../types/music'

export interface StyleSheetDialogProps {
  open: boolean
  onClose: () => void
}

export function StyleSheetDialog({ open, onClose }: StyleSheetDialogProps) {
  const styleId = useTrainerStore((s) => s.styleId)
  const selectStyle = useTrainerStore((s) => s.selectStyle)
  const dialogRef = useRef<HTMLDialogElement | null>(null)

  const availableFamilies = DANCE_FAMILIES.filter((family) => family.available)
  const [activeFamily, setActiveFamily] = useState<DanceFamilyId>(
    availableFamilies[0]?.id ?? 'zouk-lambada',
  )
  const styles = getStylesByFamily(activeFamily)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    // Fallback for browsers without <dialog closedby="any"> support (e.g. Safari)
    if ('closedBy' in HTMLDialogElement.prototype) return

    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect()
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      )
    }

    let pressedOutside = false
    const onPointerDown = (event: PointerEvent) => {
      pressedOutside = isOutside(event)
    }
    const onPointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutside(event)) {
        dialog.close()
      }
      pressedOutside = false
    }

    dialog.addEventListener('pointerdown', onPointerDown)
    dialog.addEventListener('pointerup', onPointerUp)
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown)
      dialog.removeEventListener('pointerup', onPointerUp)
    }
  }, [])

  const handleSelect = (id: string) => {
    selectStyle(id)
    dialogRef.current?.close()
  }

  return (
    <dialog
      ref={dialogRef}
      className="style-sheet-dialog"
      aria-labelledby="style-sheet-title"
      onClose={onClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="style-sheet__shell">
        <div className="style-sheet__head">
          <h1 id="style-sheet-title" className="style-sheet__title">
            Groove Style
          </h1>

          <button
            type="button"
            className="ghost-btn"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close groove style picker"
          >
            Done
          </button>
        </div>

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

        <div className="style-sheet__grid" role="group" aria-label="Dance styles">
          {styles.map((style) => {
            const isSelected = style.id === styleId
            const [minSweet, maxSweet] = style.tempo.sweetSpot
            return (
              <button
                key={style.id}
                type="button"
                className="style-pad"
                aria-pressed={isSelected}
                autoFocus={isSelected}
                onClick={() => handleSelect(style.id)}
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
      </div>
    </dialog>
  )
}
