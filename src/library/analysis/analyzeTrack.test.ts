import { describe, expect, it } from 'vitest'
import { ANALYSIS_VERSION, analyzeTrack } from './analyzeTrack'

type Pattern = 'zouk-clap' | 'lambada'

interface SynthOptions {
  bpm: number
  seconds: number
  sampleRate?: number
  /** Time of the first kick (music starts here, silence before). */
  firstKickSec: number
  pattern: Pattern
  /** Beats of pickup before the first full phrase (drums only, no kick). */
  pickupBeats?: number
  /** Every other phrase drops the kick and bass, like a breakdown. */
  breaks?: boolean
  /** Loud bass notes on the "and" of every beat, louder than the kick. */
  offbeatBass?: boolean
}

/** Deterministic noise so tests never flake. */
function noise(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648
    return (s / 2147483648) * 2 - 1
  }
}

/**
 * Synthetic Zouk / Lambada groove on a 16-step bar at kick-pulse BPM:
 * kick on every beat (accented on 1), woody rimshot on the tresillo
 * (steps 3, 6, 11, 14), hats either bright on 1 and 3 with quiet 2 and 4
 * (Lambada) or with an R&B clap on 2 and 4 (Zouk remix), and a pad whose
 * chord changes every bar.
 */
function renderGroove(o: SynthOptions): Float32Array {
  const sr = o.sampleRate ?? 22050
  const out = new Float32Array(Math.round(o.seconds * sr))
  const beat = 60 / o.bpm
  const step = beat / 4
  const rnd = noise(7)
  const pickup = o.pickupBeats ?? 0

  const add = (start: number, len: number, fn: (t: number) => number) => {
    const i0 = Math.round(start * sr)
    const n = Math.round(len * sr)
    for (let i = 0; i < n && i0 + i < out.length; i += 1) if (i0 + i >= 0) out[i0 + i] += fn(i / sr)
  }
  const kick = (t: number, vel: number) => {
    let phase = 0
    add(t, 0.3, (tt) => {
      phase += (2 * Math.PI * (55 + 95 * Math.exp(-tt / 0.012))) / sr
      return 0.8 * vel * Math.sin(phase) * Math.exp(-tt / 0.09) * Math.min(1, tt * sr / 20)
    })
  }
  const rim = (t: number) =>
    add(t, 0.08, (tt) => 0.25 * (Math.sin(2 * Math.PI * 900 * tt) * Math.exp(-tt / 0.025) + 0.4 * rnd() * Math.exp(-tt / 0.008)))
  const hat = (t: number, vel: number) => {
    let prev = 0
    add(t, 0.05, (tt) => {
      const x = rnd()
      const y = x - prev
      prev = x
      return 0.12 * vel * y * Math.exp(-tt / 0.012)
    })
  }
  const clap = (t: number) => add(t, 0.12, (tt) => 0.2 * rnd() * Math.exp(-tt / 0.03))

  const chords = [
    [220, 261.63, 329.63],
    [174.61, 220, 261.63],
    [196, 246.94, 293.66],
    [164.81, 196, 246.94],
  ]
  const totalBeats = Math.floor((o.seconds - o.firstKickSec) / beat)
  for (let b = 0; b < totalBeats; b += 1) {
    const t = o.firstKickSec + b * beat
    const phraseBeat = b - pickup
    const inPickup = phraseBeat < 0
    const phraseIndex = Math.floor(phraseBeat / 16)
    const inBreak = o.breaks === true && !inPickup && phraseIndex % 2 === 1
    const beatInBar = ((phraseBeat % 4) + 4) % 4
    if (!inPickup && !inBreak) kick(t, o.offbeatBass ? 0.35 : [1, 0.7, 0.85, 0.65][beatInBar])
    if (o.offbeatBass && !inPickup && !inBreak) {
      add(t + beat / 2, beat * 0.4, (tt) => 0.9 * Math.sin(2 * Math.PI * 49 * tt) * Math.exp(-tt / 0.15) * Math.min(1, (tt * sr) / 10))
    }
    for (let s = 0; s < 4; s += 1) {
      const st = beatInBar * 4 + s
      const ts = t + s * step
      if ([3, 6, 11, 14].includes(st) && !inBreak) rim(ts)
      if (o.pattern === 'lambada') {
        if ([0, 8].includes(st)) hat(ts, 1)
        else if ([3, 6, 11, 14].includes(st)) hat(ts, 0.9)
        else if (st % 2 === 0) hat(ts, 0.25)
      } else {
        if ([4, 12].includes(st)) {
          hat(ts, 1)
          if (!inBreak) clap(ts)
        } else if ([3, 6, 11, 14].includes(st)) hat(ts, 0.8)
        else if (st % 2 === 0) hat(ts, 0.4)
      }
    }
    // Pad: one chord per bar, changing on the downbeat.
    if (!inPickup && beatInBar === 0) {
      const chord = chords[Math.floor(phraseBeat / 4) % chords.length]
      add(t, beat * 4, (tt) => chord.reduce((a, f) => a + 0.04 * Math.sin(2 * Math.PI * f * tt), 0) * Math.min(1, tt / 0.02))
    }
  }
  return out
}

/** Distance between two times on a circular grid of the given period. */
function circularDiff(a: number, b: number, period: number): number {
  const d = (((a - b) % period) + period) % period
  return Math.min(d, period - d)
}

describe('analyzeTrack', () => {
  it.each([
    [73, 0.31, 'zouk-clap'],
    [87.5, 0.12, 'lambada'],
    [95, 0.5, 'lambada'],
  ] as const)('finds %s BPM and puts the grid on the kicks', (bpm, firstKick, pattern) => {
    const pcm = renderGroove({ bpm, seconds: 90, firstKickSec: firstKick, pattern })
    const a = analyzeTrack(pcm, 22050)
    const period = 60 / bpm
    expect(a.version).toBe(ANALYSIS_VERSION)
    expect(Math.abs(a.bpm - bpm)).toBeLessThan(0.05)
    expect(a.firstBeatSec).toBeGreaterThanOrEqual(0)
    expect(a.firstBeatSec).toBeLessThan(period)
    expect(circularDiff(a.firstBeatSec, firstKick, period)).toBeLessThan(0.01)
    expect(a.confidence).toBeGreaterThan(0.6)
  })

  it('keeps the grid on the kick when bass notes hit on the "and"', () => {
    const bpm = 80
    const firstKick = 0.25
    const pcm = renderGroove({ bpm, seconds: 90, firstKickSec: firstKick, pattern: 'zouk-clap', offbeatBass: true })
    const a = analyzeTrack(pcm, 22050)
    expect(Math.abs(a.bpm - bpm)).toBeLessThan(0.05)
    expect(circularDiff(a.firstBeatSec, firstKick, 60 / bpm)).toBeLessThan(0.01)
  })

  it('works at other sample rates', () => {
    const pcm = renderGroove({ bpm: 87.5, seconds: 60, firstKickSec: 0.2, pattern: 'lambada', sampleRate: 44100 })
    const a = analyzeTrack(pcm, 44100)
    expect(Math.abs(a.bpm - 87.5)).toBeLessThan(0.05)
    expect(circularDiff(a.firstBeatSec, 0.2, 60 / 87.5)).toBeLessThan(0.01)
  })

  it.each([3, 6, 13])('finds the phrase start after a silent intro and a %s-beat pickup', (pickupBeats) => {
    const bpm = 80
    const period = 60 / bpm
    const firstKick = 1.3
    const pcm = renderGroove({ bpm, seconds: 150, firstKickSec: firstKick, pattern: 'zouk-clap', pickupBeats, breaks: true })
    const a = analyzeTrack(pcm, 22050)
    const phraseLen = 16 * period
    const expected = (firstKick + pickupBeats * period) % phraseLen
    expect(Math.abs(a.bpm - bpm)).toBeLessThan(0.05)
    expect(a.phraseStartSec).toBeGreaterThanOrEqual(0)
    expect(a.phraseStartSec).toBeLessThan(phraseLen)
    expect(Math.abs(a.phraseStartSec - expected)).toBeLessThan(0.01)
  })

  it('reports per-phrase energy with the breakdowns quieter', () => {
    const bpm = 80
    const pcm = renderGroove({ bpm, seconds: 150, firstKickSec: 0, pattern: 'zouk-clap', breaks: true })
    const a = analyzeTrack(pcm, 22050)
    const phraseLen = (16 * 60) / bpm
    expect(a.phraseEnergy.length).toBe(Math.ceil((a.durationSec - a.phraseStartSec) / phraseLen))
    expect(Math.max(...a.phraseEnergy)).toBe(1)
    // Phrases alternate groove / breakdown.
    expect(a.phraseEnergy[1]).toBeLessThan(a.phraseEnergy[0] * 0.8)
    expect(a.phraseEnergy[3]).toBeLessThan(a.phraseEnergy[2] * 0.8)
  })

  it('tells a pure 3-3-2 Lambada groove from a Zouk remix clap groove', () => {
    const lambada = analyzeTrack(renderGroove({ bpm: 88, seconds: 90, firstKickSec: 0.1, pattern: 'lambada' }), 22050)
    const zouk = analyzeTrack(renderGroove({ bpm: 74, seconds: 90, firstKickSec: 0.1, pattern: 'zouk-clap' }), 22050)
    expect(['cabo-lambada', 'classic-lambada']).toContain(lambada.style)
    expect(zouk.style).toBe('club-zouk')
    expect(lambada.styleConfidence).toBeGreaterThan(0)
    expect(zouk.styleConfidence).toBeGreaterThan(0)
  })

  it('measures loudness like BS.1770 (1 kHz sine at -20 dBFS RMS reads about -20)', () => {
    const sr = 22050
    const pcm = new Float32Array(sr * 10)
    const amp = Math.SQRT2 * 0.1
    for (let i = 0; i < pcm.length; i += 1) pcm[i] = amp * Math.sin((2 * Math.PI * 1000 * i) / sr)
    const a = analyzeTrack(pcm, sr)
    expect(Math.abs(a.loudnessDb - -20)).toBeLessThan(0.5)
  })

  it('returns a zero-confidence result for silence', () => {
    const a = analyzeTrack(new Float32Array(22050 * 30), 22050)
    expect(a.confidence).toBe(0)
    expect(a.styleConfidence).toBe(0)
    expect(a.loudnessDb).toBe(-100)
    expect(Number.isFinite(a.bpm)).toBe(true)
    expect(a.durationSec).toBe(30)
    expect(a.phraseEnergy.every((e) => e === 0)).toBe(true)
  })

  it('handles very short and empty input without throwing', () => {
    const short = analyzeTrack(renderGroove({ bpm: 80, seconds: 1, firstKickSec: 0, pattern: 'lambada' }), 22050)
    expect(short.confidence).toBe(0)
    expect(short.durationSec).toBe(1)
    const empty = analyzeTrack(new Float32Array(0), 22050)
    expect(empty.durationSec).toBe(0)
    expect(empty.phraseEnergy).toEqual([])
  })

  it('rejects an invalid sample rate', () => {
    expect(() => analyzeTrack(new Float32Array(100), 0)).toThrow()
  })
})
