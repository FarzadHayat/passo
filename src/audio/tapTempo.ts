const MIN_BPM = 52
const MAX_BPM = 140
const MAX_TAPS = 6
const RESET_GAP_MS = 2200

export class TapTempoTracker {
  private taps: number[] = []

  tap(nowMs: number = performance.now()): number | null {
    if (this.taps.length > 0) {
      const last = this.taps[this.taps.length - 1]
      if (nowMs <= last) {
        return this.computeBpm()
      }
      if (nowMs - last > RESET_GAP_MS) {
        this.taps = [nowMs]
        return null
      }
    }

    this.taps.push(nowMs)
    if (this.taps.length > MAX_TAPS) {
      this.taps.shift()
    }

    return this.computeBpm()
  }

  reset(): void {
    this.taps = []
  }

  getTapCount(): number {
    return this.taps.length
  }

  private computeBpm(): number | null {
    if (this.taps.length < 2) {
      return null
    }
    const spanMs = this.taps[this.taps.length - 1] - this.taps[0]
    const intervals = this.taps.length - 1
    const avgIntervalMs = spanMs / intervals
    if (avgIntervalMs <= 0) {
      return null
    }
    const rawBpm = Math.round(60000 / avgIntervalMs)
    return Math.max(MIN_BPM, Math.min(MAX_BPM, rawBpm))
  }
}
