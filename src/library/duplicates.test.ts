import { describe, expect, it, vi } from 'vitest'
import { findDuplicate, hashAudio } from './duplicates'
import type { LibraryTrack } from './types'

const track = (id: string, sizeBytes: number, contentHash?: string): LibraryTrack => ({
  id,
  title: id,
  artist: '',
  fileName: `${id}.mp3`,
  sizeBytes,
  contentHash,
  addedAt: 0,
  analysis: null,
  crate: null,
  error: null,
})

describe('findDuplicate', () => {
  it('skips hashing when no track has the same size', async () => {
    const load = vi.fn()
    const result = await findDuplicate(new Blob(['abc']), [track('a', 99)], load, vi.fn())
    expect(result).toEqual({ duplicate: null, hash: null })
    expect(load).not.toHaveBeenCalled()
  })

  it('catches the same audio under a different name', async () => {
    const audio = new Blob(['same bytes'])
    const old = track('old', audio.size)
    const remember = vi.fn()
    const result = await findDuplicate(new Blob(['same bytes']), [old], async () => audio, remember)
    expect(result.duplicate?.id).toBe('old')
    expect(remember).toHaveBeenCalledWith({ ...old, contentHash: await hashAudio(audio) })
  })

  it('keeps different audio of the same size', async () => {
    const stored = track('old', 3, await hashAudio(new Blob(['abc'])))
    const load = vi.fn()
    const result = await findDuplicate(new Blob(['xyz']), [stored], load, vi.fn())
    expect(result.duplicate).toBeNull()
    expect(result.hash).toBe(await hashAudio(new Blob(['xyz'])))
    expect(load).not.toHaveBeenCalled()
  })
})
