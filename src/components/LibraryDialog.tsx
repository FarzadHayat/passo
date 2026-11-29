import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { isAudioFile } from '../library/trackName'
import { useLibraryStore } from '../library/useLibraryStore'
import { crateNames, energyBand, libraryBands } from '../library/musicFilter'

const ENERGY_LABELS = { chill: 'Chill', groove: 'Groove', hype: 'Hype' } as const

export function LibraryDialog() {
  const open = useLibraryStore((s) => s.dialogOpen)
  const setOpen = useLibraryStore((s) => s.setDialogOpen)
  const tracks = useLibraryStore((s) => s.tracks)
  const pending = useLibraryStore((s) => s.pending)
  const addFiles = useLibraryStore((s) => s.addFiles)
  const setCrate = useLibraryStore((s) => s.setCrate)
  const remove = useLibraryStore((s) => s.remove)
  const removeAll = useLibraryStore((s) => s.removeAll)
  const importing = useLibraryStore((s) => s.importing)
  const stopImport = useLibraryStore((s) => s.stopImport)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [notice, setNotice] = useState('')
  /** A folder pick waiting for the dancer to confirm it is the right one. */
  const [folderPick, setFolderPick] = useState<{ name: string; files: File[] } | null>(null)
  const [confirmClear, setConfirmClear] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  const add = async (files: File[]) => {
    setFolderPick(null)
    const added = await addFiles(files)
    setNotice(added === 0 ? 'No new songs found' : '')
  }

  const onPick = (event: ChangeEvent<HTMLInputElement>, isFolder: boolean) => {
    const input = event.currentTarget
    const files = Array.from(input.files ?? []).filter(isAudioFile)
    input.value = ''
    if (files.length === 0) {
      setNotice('No songs found')
      return
    }
    if (isFolder) {
      // Folder pickers make it easy to grab the parent folder by mistake, so show what was picked.
      const name = files[0]?.webkitRelativePath.split('/')[0] || 'this folder'
      setFolderPick({ name, files })
      return
    }
    void add(files)
  }

  const bands = libraryBands(tracks)
  const crates = crateNames(tracks)
  const sorted = [...tracks].sort(
    (a, b) => (a.analysis?.bpm ?? Infinity) - (b.analysis?.bpm ?? Infinity),
  )
  const status = importing
    ? `Adding ${importing.done.toLocaleString()} of ${importing.total.toLocaleString()}…`
    : pending > 0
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
            onChange={(e) => onPick(e, false)}
          />
        </label>
        <label className="header-btn library-pick">
          Add folder
          <input
            className="sr-only"
            type="file"
            multiple
            ref={(el) => el?.setAttribute('webkitdirectory', '')}
            onChange={(e) => onPick(e, true)}
          />
        </label>
      </div>

      <p className="library-dialog__note">Stays on this device. Nothing is uploaded.</p>

      {folderPick && (
        <div className="library-confirm" role="group" aria-labelledby="library-folder-q">
          <p id="library-folder-q" className="library-confirm__text">
            Add {folderPick.files.length.toLocaleString()} songs from “{folderPick.name}”?
          </p>
          <button type="button" className="header-btn" onClick={() => void add(folderPick.files)}>
            Add
          </button>
          <button type="button" className="header-btn" onClick={() => setFolderPick(null)}>
            Cancel
          </button>
        </div>
      )}

      <div className="library-dialog__statusrow">
        <p className="library-dialog__status" role="status" aria-live="polite">
          {status}
        </p>
        {importing && (
          <button type="button" className="header-btn" onClick={stopImport}>
            Stop
          </button>
        )}
      </div>

      {sorted.length > 0 && (
        <ul className="library-list">
          {sorted.map((track) => {
            const label = track.artist ? `${track.title}, ${track.artist}` : track.title
            return (
              <li key={track.id} className="library-row" data-error={track.error ? 'true' : 'false'}>
                <div className="library-row__text">
                  <span className="library-row__title">{track.title}</span>
                  {track.artist && <span className="library-row__artist">{track.artist}</span>}
                </div>
                <span className="library-row__bpm">
                  {track.error
                    ? 'Unreadable'
                    : track.analysis
                      ? `${Math.round(track.analysis.bpm)} · ${ENERGY_LABELS[energyBand(track.analysis, bands)]}`
                      : '…'}
                </span>
                <CrateField
                  label={`Crate for ${label}`}
                  value={track.crate ?? null}
                  crates={crates}
                  onChange={(crate) => void setCrate(track.id, crate)}
                />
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

      {tracks.length > 0 && !importing && (
        <div className="library-dialog__foot">
          {confirmClear ? (
            <>
              <span className="library-confirm__text">Remove all {tracks.length.toLocaleString()} songs?</span>
              <button
                type="button"
                className="header-btn library-danger"
                onClick={() => {
                  setConfirmClear(false)
                  void removeAll()
                }}
              >
                Remove all
              </button>
              <button type="button" className="header-btn" onClick={() => setConfirmClear(false)}>
                Cancel
              </button>
            </>
          ) : (
            <button type="button" className="header-btn" onClick={() => setConfirmClear(true)}>
              Remove all
            </button>
          )}
        </div>
      )}
    </dialog>
  )
}

const NEW_CRATE = '\u0000new'

/** Pick an existing crate, none, or type a new one in place. */
function CrateField({
  label,
  value,
  crates,
  onChange,
}: {
  label: string
  value: string | null
  crates: readonly string[]
  onChange: (crate: string | null) => void
}) {
  const [typing, setTyping] = useState(false)

  if (typing) {
    const finish = (input: HTMLInputElement, save: boolean) => {
      setTyping(false)
      if (save && input.value.trim()) onChange(input.value)
    }
    return (
      <input
        className="library-row__style"
        placeholder="New crate name"
        aria-label={`New ${label.charAt(0).toLowerCase()}${label.slice(1)}`}
        autoFocus
        onBlur={(e) => finish(e.currentTarget, true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') finish(e.currentTarget, true)
          if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            finish(e.currentTarget, false)
          }
        }}
      />
    )
  }

  return (
    <select
      className="library-row__style"
      aria-label={label}
      value={value ?? ''}
      onChange={(e) => {
        const next = e.currentTarget.value
        if (next === NEW_CRATE) setTyping(true)
        else onChange(next || null)
      }}
    >
      <option value="">No crate</option>
      {crates.map((name) => (
        <option key={name} value={name}>
          {name}
        </option>
      ))}
      <option value={NEW_CRATE}>New crate…</option>
    </select>
  )
}
