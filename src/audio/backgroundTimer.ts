/**
 * A repeating timer that keeps ticking when the tab is hidden or the phone screen is off.
 *
 * Browsers slow page timers in background tabs to about once a second, which starves
 * audio schedulers and makes playback stutter. Timers inside a Web Worker are not
 * throttled that way, so the worker sends the ticks and the callback runs on the page.
 * Falls back to a plain interval where workers are unavailable (tests, old browsers).
 */
export interface BackgroundTimer {
  stop(): void
}

const WORKER_SOURCE = `
let id = null
onmessage = (e) => {
  if (id !== null) clearInterval(id)
  id = null
  if (e.data > 0) id = setInterval(() => postMessage(0), e.data)
}
`

let worker: Worker | null = null
let workerFailed = false
const callbacks = new Map<number, { cb: () => void; ms: number }>()
let nextId = 1
let runningMs = 0

function getWorker(): Worker | null {
  if (worker || workerFailed) return worker
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    workerFailed = true
    return null
  }
  try {
    const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }))
    worker = new Worker(url)
    URL.revokeObjectURL(url)
    worker.onmessage = () => {
      for (const { cb } of callbacks.values()) cb()
    }
  } catch {
    workerFailed = true
    worker = null
  }
  return worker
}

/** The worker ticks at the fastest interval any caller asked for. */
function syncWorkerInterval(w: Worker): void {
  const ms = callbacks.size ? Math.min(...[...callbacks.values()].map((c) => c.ms)) : 0
  if (ms === runningMs) return
  runningMs = ms
  w.postMessage(ms)
}

export function startBackgroundTimer(cb: () => void, ms: number): BackgroundTimer {
  const w = getWorker()
  if (!w) {
    const id = setInterval(cb, ms)
    return { stop: () => clearInterval(id) }
  }
  const id = nextId++
  callbacks.set(id, { cb, ms })
  syncWorkerInterval(w)
  return {
    stop: () => {
      if (!callbacks.delete(id)) return
      syncWorkerInterval(w)
    },
  }
}
