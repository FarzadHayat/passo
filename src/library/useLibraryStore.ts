import { create } from 'zustand'
import { ANALYSIS_VERSION } from './analysis/analyzeTrack'
import * as db from './db'
import { findDuplicate } from './duplicates'
import { crateFromPath } from './musicFilter'
import { isAudioFile, parseTrackName } from './trackName'
import type { LibraryTrack, TrackAnalysis } from './types'

const ANALYSIS_SAMPLE_RATE = 22050

interface LibraryStore {
  tracks: LibraryTrack[]
  loaded: boolean
  /** Tracks still waiting for (or in) analysis. */
  pending: number
  /** Files being copied into the library right now. */
  importing: { done: number; total: number } | null
  dialogOpen: boolean
  setDialogOpen: (open: boolean) => void
  load: () => Promise<void>
  addFiles: (files: readonly File[]) => Promise<number>
  /** Stop copying files in. Songs already added still get analysed. */
  stopImport: () => void
  setCrate: (id: string, crate: string | null) => Promise<void>
  remove: (id: string) => Promise<void>
  removeAll: () => Promise<void>
}

type WorkerReply = { id: string; analysis: TrackAnalysis } | { id: string; error: string }

let worker: Worker | null = null
const waiting = new Map<string, (reply: WorkerReply) => void>()

function getWorker(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./analysis/analysis.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (event: MessageEvent<WorkerReply>) => {
    const resolve = waiting.get(event.data.id)
    waiting.delete(event.data.id)
    resolve?.(event.data)
  }
  worker.onerror = () => {
    for (const [id, resolve] of waiting) resolve({ id, error: 'Analysis failed' })
    waiting.clear()
    worker?.terminate()
    worker = null
  }
  return worker
}

async function decodeMono(blob: Blob): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(1, 1, ANALYSIS_SAMPLE_RATE)
  const buffer = await ctx.decodeAudioData(await blob.arrayBuffer())
  const mono = new Float32Array(buffer.length)
  for (let ch = 0; ch < buffer.numberOfChannels; ch += 1) {
    const data = buffer.getChannelData(ch)
    for (let i = 0; i < data.length; i += 1) mono[i] += data[i] / buffer.numberOfChannels
  }
  return mono
}

async function analyze(id: string, blob: Blob): Promise<WorkerReply> {
  let pcm: Float32Array
  try {
    pcm = await decodeMono(blob)
  } catch {
    return { id, error: 'This file could not be read' }
  }
  return new Promise((resolve) => {
    waiting.set(id, resolve)
    getWorker().postMessage({ id, pcm, sampleRate: ANALYSIS_SAMPLE_RATE }, [pcm.buffer])
  })
}

function needsAnalysis(track: LibraryTrack): boolean {
  if (track.error) return false
  return !track.analysis || track.analysis.version < ANALYSIS_VERSION
}

export const useLibraryStore = create<LibraryStore>((set, get) => {
  const queue: string[] = []
  let running = false
  let stopRequested = false

  const replace = (track: LibraryTrack) => {
    set((state) => ({ tracks: state.tracks.map((t) => (t.id === track.id ? track : t)) }))
  }

  const runQueue = async () => {
    if (running) return
    running = true
    while (queue.length > 0) {
      set({ pending: queue.length })
      const id = queue[0]
      const track = get().tracks.find((t) => t.id === id)
      const blob = track ? await db.loadAudio(id).catch(() => null) : null
      if (track && blob) {
        const reply = await analyze(id, blob)
        const current = get().tracks.find((t) => t.id === id)
        if (current) {
          const next: LibraryTrack =
            'analysis' in reply
              ? { ...current, analysis: reply.analysis, error: null }
              : { ...current, error: reply.error }
          replace(next)
          await db.saveTrack(next).catch(() => undefined)
        }
      }
      queue.shift()
    }
    set({ pending: 0 })
    running = false
  }

  const enqueue = (ids: string[]) => {
    for (const id of ids) if (!queue.includes(id)) queue.push(id)
    set({ pending: queue.length })
    void runQueue()
  }

  return {
    tracks: [],
    loaded: false,
    pending: 0,
    importing: null,
    dialogOpen: false,
    setDialogOpen: (open) => set({ dialogOpen: open }),

    load: async () => {
      if (get().loaded) return
      try {
        const tracks = await db.loadTracks()
        tracks.sort((a, b) => a.addedAt - b.addedAt)
        set({ tracks, loaded: true })
        enqueue(tracks.filter(needsAnalysis).map((t) => t.id))
      } catch {
        set({ loaded: true })
      }
    },

    addFiles: async (files) => {
      const remember = (track: LibraryTrack) => {
        replace(track)
        void db.saveTrack(track).catch(() => undefined)
      }
      const audio = files.filter(isAudioFile)
      const added: LibraryTrack[] = []
      let order = Date.now()
      stopRequested = false
      set({ importing: { done: 0, total: audio.length } })
      for (const [index, file] of audio.entries()) {
        if (stopRequested) break
        set({ importing: { done: index, total: audio.length } })
        let contentHash: string | null = null
        try {
          const found = await findDuplicate(file, get().tracks, db.loadAudio, remember)
          if (found.duplicate) continue
          contentHash = found.hash
        } catch {
          // Could not read a file to compare: add it rather than lose it.
        }
        const { artist, title } = parseTrackName(file.name)
        const track: LibraryTrack = {
          id: crypto.randomUUID(),
          title,
          artist,
          fileName: file.name,
          sizeBytes: file.size,
          ...(contentHash ? { contentHash } : {}),
          addedAt: order++,
          analysis: null,
          crate: crateFromPath(file.webkitRelativePath),
          error: null,
        }
        try {
          await db.addTrack(track, file)
          added.push(track)
          set((state) => ({ tracks: [...state.tracks, track] }))
          enqueue([track.id])
        } catch {
          // Storage full or blocked: stop adding, keep what fit.
          break
        }
      }
      set({ importing: null })
      if (added.length > 0) {
        void db.requestPersistentStorage()
      }
      return added.length
    },

    stopImport: () => {
      stopRequested = true
    },

    removeAll: async () => {
      stopRequested = true
      queue.splice(1)
      const ids = get().tracks.map((t) => t.id)
      set({ tracks: [], pending: queue.length })
      for (const id of ids) await db.deleteTrack(id).catch(() => undefined)
    },

    setCrate: async (id, crate) => {
      const track = get().tracks.find((t) => t.id === id)
      const name = crate?.trim() || null
      if (!track || track.crate === name) return
      const next: LibraryTrack = { ...track, crate: name }
      replace(next)
      await db.saveTrack(next).catch(() => undefined)
    },

    remove: async (id) => {
      const index = queue.indexOf(id)
      if (index > 0) queue.splice(index, 1)
      set((state) => ({ tracks: state.tracks.filter((t) => t.id !== id) }))
      await db.deleteTrack(id).catch(() => undefined)
    },
  }
})
