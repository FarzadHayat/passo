import { useEffect, useRef } from 'react'
import { GUIDE_SECTIONS } from '../data/controlHints'

export interface QuickGuideDialogProps {
  open: boolean
  onClose: () => void
}

export function QuickGuideDialog({ open, onClose }: QuickGuideDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null)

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

    const onBackdropClick = (event: MouseEvent) => {
      if (event.target !== dialog) return
      const rect = dialog.getBoundingClientRect()
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width
      if (!inside) {
        dialog.close()
      }
    }

    dialog.addEventListener('click', onBackdropClick)
    return () => {
      dialog.removeEventListener('click', onBackdropClick)
    }
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className="guide-dialog"
      aria-labelledby="guide-dialog-title"
      onClose={onClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="guide-dialog__shell">
        <div className="guide-dialog__head">
          <h2 id="guide-dialog-title" className="guide-dialog__title">
            Controls guide
          </h2>
          <button
            type="button"
            className="ghost-btn"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close controls guide"
          >
            Close
          </button>
        </div>

        <p className="guide-dialog__note">
          Hold any button on touch (or hover on desktop) for a quick hint without triggering it.
        </p>

        <div className="guide-dialog__sections">
          {GUIDE_SECTIONS.map((section) => (
            <section key={section.heading} className="guide-section">
              <h3 className="guide-section__title">{section.heading}</h3>
              <dl className="guide-list">
                {section.items.map((item) => (
                  <div key={item.title} className="guide-list__row">
                    <dt className="guide-list__term">{item.title}</dt>
                    <dd className="guide-list__desc">{item.body}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </dialog>
  )
}
