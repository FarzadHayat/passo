import type { LibraryTrack } from './types'

/**
 * On-device storage for My Music. Track details and the audio files live in
 * this browser's IndexedDB; nothing is uploaded anywhere.
 */
const DB_NAME = 'passo-library'
const DB_VERSION = 1
const TRACKS = 'tracks'
const AUDIO = 'audio'

let dbPromise: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(TRACKS)) db.createObjectStore(TRACKS, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(AUDIO)) db.createObjectStore(AUDIO)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Could not open music library'))
  })
  dbPromise.catch(() => {
    dbPromise = null
  })
  return dbPromise
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('Library write failed'))
    tx.onabort = () => reject(tx.error ?? new Error('Library write aborted'))
  })
}

export async function loadTracks(): Promise<LibraryTrack[]> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const request = db.transaction(TRACKS, 'readonly').objectStore(TRACKS).getAll()
    request.onsuccess = () => resolve(request.result as LibraryTrack[])
    request.onerror = () => reject(request.error ?? new Error('Could not read music library'))
  })
}

export async function addTrack(track: LibraryTrack, audio: Blob): Promise<void> {
  const db = await openDb()
  const tx = db.transaction([TRACKS, AUDIO], 'readwrite')
  tx.objectStore(TRACKS).put(track)
  tx.objectStore(AUDIO).put(audio, track.id)
  await done(tx)
}

export async function saveTrack(track: LibraryTrack): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(TRACKS, 'readwrite')
  tx.objectStore(TRACKS).put(track)
  await done(tx)
}

export async function deleteTrack(id: string): Promise<void> {
  const db = await openDb()
  const tx = db.transaction([TRACKS, AUDIO], 'readwrite')
  tx.objectStore(TRACKS).delete(id)
  tx.objectStore(AUDIO).delete(id)
  await done(tx)
}

export async function loadAudio(id: string): Promise<Blob | null> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const request = db.transaction(AUDIO, 'readonly').objectStore(AUDIO).get(id)
    request.onsuccess = () => resolve((request.result as Blob | undefined) ?? null)
    request.onerror = () => reject(request.error ?? new Error('Could not read track audio'))
  })
}

/** Ask the browser not to evict the library under storage pressure. */
export async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist()
    }
  } catch {
    // Not supported; the library still works, it may just be evicted.
  }
}
