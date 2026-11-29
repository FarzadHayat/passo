/**
 * Audio buffer size requested from the browser, in seconds.
 *
 * The 'playback' hint gives Chromium on Linux only about 21ms of buffer, so a brief CPU
 * spike elsewhere on the machine starves it and the sound stutters. A 0.1s hint gives
 * about 100ms of buffer. The price is a later start, which heardLatency() makes up for
 * so the counts on screen stay in time with what the dancer hears.
 */
const LATENCY_HINT_SEC = 0.1

export function createPlaybackContext(): AudioContext {
  const globalObj = globalThis as typeof globalThis & {
    webkitAudioContext?: typeof AudioContext
  }
  const Ctor = globalObj.AudioContext ?? globalObj.webkitAudioContext
  if (!Ctor) {
    throw new Error('Web Audio API is not supported in this environment')
  }
  try {
    return new Ctor({ latencyHint: LATENCY_HINT_SEC })
  } catch {
    return new Ctor()
  }
}

/** Seconds between the context clock and the sound coming out of the speakers. */
export function heardLatency(ctx: AudioContext): number {
  const latency = ctx.outputLatency || ctx.baseLatency || 0
  return Number.isFinite(latency) ? Math.max(0, Math.min(1, latency)) : 0
}

/**
 * The context time the dancer is hearing right now, smooth between audio callbacks.
 *
 * currentTime only moves once per audio buffer (about 11 times a second with a 0.1s
 * buffer), which made the waveform animate at that rate. The output timestamp pairs a
 * context time with the moment it reached the speakers, so it can be carried forward
 * to the current frame.
 */
export function heardTime(ctx: AudioContext): number {
  const ts = typeof ctx.getOutputTimestamp === 'function' ? ctx.getOutputTimestamp() : null
  if (ts?.contextTime && ts.performanceTime && typeof performance !== 'undefined') {
    const t = ts.contextTime + (performance.now() - ts.performanceTime) / 1000
    if (Number.isFinite(t)) return Math.min(t, ctx.currentTime)
  }
  return ctx.currentTime - heardLatency(ctx)
}
