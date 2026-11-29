import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useLibraryStore } from '../library/useLibraryStore'
import { trackStyle, type TrackStyleId } from '../library/types'
import { getStylesByFamily } from '../styles/registry'

const STYLE_OPTIONS = getStylesByFamily('zouk-lambada').map((style) => ({
  id: style.id as TrackStyleId,
  name: style.name,
}))

export function LibraryDialog() {
  const open = useLibraryStore((s) => s.dialogOpen)
  const setOpen = useLibraryStore((s) => s.setDialogOpen)
  const tracks = useLibraryStore((s) => s.tracks)
  const pending = useLibraryStore((s) => s.pending)
  const addFiles = useLibraryStore((s) => s.addFiles)
  const setStyle = useLibraryStore((s) => s.setStyle)
  const remove = useLibraryStore((s) => s.remove)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  const onPick = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const files = Array.from(input.files ?? [])
    input.value = ''
    if (files.length === 0) return
    const added = await addFiles(files)
    setNotice(added === 0 ? 'No new audio files found' : '')
  }

  const sorted = [...tracks].sort(
    (a, b) => (a.analysis?.bpm ?? Infinity) - (b.analysis?.bpm ?? Infinity),
  )
  const status =
    pending > 0
      ? `Analyzing ${pending} ${pending === 1 ? 'track' : 'tracks'}…`
      : notice || `${tracks.length} ${tracks.length === 1 ? 'track' : 'tracks'}`

  return (
    <dialog
      ref={dialogRef}
      className="library-dialog"
      aria-labelledby="library-title"
      onClose={() => setOpen(false)}
    >
      <div className="library-dialog__head">
        <h2 id="library-title" className="library-dialog__title">
          My Music
        </h2>
        <button
          type="button"
          className="header-btn"
          onClick={() => setOpen(false)}
          aria-label="Close My Music"
        >
          <svg className="header-btn__icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6L18 18M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div className="library-dialog__actions">
        <label className="header-btn library-pick">
          Add songs
          <input
            className="sr-only"
            type="file"
            multiple
            accept="audio/*,.mp3,.m4a,.aac,.flac,.wav,.ogg,.opus,.aiff"
            onChange={(e) => void onPick(e)}
          />
        </label>
        <label className="header-btn library-pick">
          Add folder
          <input
            className="sr-only"
            type="file"
            multiple
            ref={(el) => el?.setAttribute('webkitdirectory', '')}
            onChange={(e) => void onPick(e)}
          />
        </label>
      </div>

      <p className="library-dialog__note">Stays on this device. Nothing is uploaded.</p>

      <p className="library-dialog__status" role="status" aria-live="polite">
        {status}
      </p>

      {sorted.length > 0 && (
        <ul className="library-list">
          {sorted.map((track) => {
            const style = trackStyle(track)
            const label = track.artist ? `${track.title}, ${track.artist}` : track.title
            return (
              <li key={track.id} className="library-row" data-error={track.error ? 'true' : 'false'}>
                <div className="library-row__text">
                  <span className="library-row__title">{track.title}</span>
                  {track.artist && <span className="library-row__artist">{track.artist}</span>}
                </div>
                <span className="library-row__bpm">
                  {track.error ? 'Unreadable' : track.analysis ? Math.round(track.analysis.bpm) : '…'}
                </span>
                <select
                  className="library-row__style"
                  aria-label={`Style for ${label}`}
                  value={style ?? ''}
                  disabled={!track.analysis}
                  onChange={(e) => void setStyle(track.id, e.currentTarget.value as TrackStyleId)}
                >
                  {!style && <option value="">…</option>}
                  {STYLE_OPTIONS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="library-row__remove"
                  onClick={() => void remove(track.id)}
                  aria-label={`Remove ${label}`}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M7 7L17 17M17 7L7 17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </dialog>
  )
}
