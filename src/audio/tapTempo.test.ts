import { describe, expect, it } from 'vitest'
import { TapTempoTracker } from './tapTempo'

describe('TapTempoTracker', () => {
  it('returns null on first tap and computes accurate BPM from subsequent taps', () => {
    const tracker = new TapTempoTracker()
    expect(tracker.tap(1000)).toBeNull()
    // 750ms interval = 80 BPM
    expect(tracker.tap(1750)).toBe(80)
    expect(tracker.tap(2500)).toBe(80)
    expect(tracker.getTapCount()).toBe(3)
  })

  it('uses a rolling window of up to 6 taps so tempo shifts converge', () => {
    const tracker = new TapTempoTracker()
    let t = 0
    // 4 taps at 60 BPM (1000ms)
    for (let i = 0; i < 4; i += 1) {
      tracker.tap(t)
      t += 1000
    }
    // 6 taps at 100 BPM (600ms)
    let bpm: number | null = null
    for (let i = 0; i < 6; i += 1) {
      bpm = tracker.tap(t)
      t += 600
    }
    expect(tracker.getTapCount()).toBe(6)
    expect(bpm).toBe(100)
  })

  it('resets after a gap larger than 2200ms', () => {
    const tracker = new TapTempoTracker()
    tracker.tap(1000)
    expect(tracker.tap(1750)).toBe(80)
    // Gap of 2500ms resets
    expect(tracker.tap(4250)).toBeNull()
    expect(tracker.getTapCount()).toBe(1)
    // Next tap at 600ms interval = 100 BPM
    expect(tracker.tap(4850)).toBe(100)
  })

  it('clamps BPM to 52..140 range and supports explicit reset', () => {
    const tracker = new TapTempoTracker()
    tracker.tap(0)
    expect(tracker.tap(200)).toBe(140) // 300 BPM clamped to 140

    tracker.reset()
    expect(tracker.getTapCount()).toBe(0)
    tracker.tap(0)
    expect(tracker.tap(1800)).toBe(52) // 33 BPM clamped to 52
  })
})
