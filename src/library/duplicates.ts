import type { LibraryTrack } from './types'

/** SHA-256 of the file's bytes, as hex. Same audio gives the same hash whatever the file is called. */
export async function hashAudio(audio: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await audio.arrayBuffer())
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Find a track already in the library with the same audio as `file`.
 * Identical audio always has the same byte size, so only same-size tracks are
 * hashed; most imports never hash anything. Hashes worked out for older tracks
 * go to `remember` so they are not recomputed.
 */
export async function findDuplicate(
  file: Blob,
  tracks: readonly LibraryTrack[],
  loadAudio: (id: string) => Promise<Blob | null>,
  remember: (track: LibraryTrack) => void,
): Promise<{ duplicate: LibraryTrack | null; hash: string | null }> {
  const sameSize = tracks.filter((t) => t.sizeBytes === file.size)
  if (sameSize.length === 0) return { duplicate: null, hash: null }
  const hash = await hashAudio(file)
  for (const track of sameSize) {
    let trackHash = track.contentHash
    if (!trackHash) {
      const audio = await loadAudio(track.id)
      if (!audio) continue
      trackHash = await hashAudio(audio)
      remember({ ...track, contentHash: trackHash })
    }
    if (trackHash === hash) return { duplicate: track, hash }
  }
  return { duplicate: null, hash }
}
