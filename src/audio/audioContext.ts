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
