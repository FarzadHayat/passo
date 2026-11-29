/**
 * Track analysis for My Music: tempo, beat grid, phrase alignment, loudness
 * and style, computed from decoded mono PCM.
 *
 * Pure and dependency-free so it runs in a Web Worker and in Node. The steps:
 * 1. One pass over the samples: band envelopes (low / mid / high) at ~3 ms
 *    resolution plus K-weighted power for loudness.
 * 2. Onset envelopes, a coarse tempo from autocorrelation, folded into the
 *    kick-pulse range, then a precise whole-track fit (one constant tempo).
 * 3. Beat phase from the kick band folded over one beat period, checked
 *    against the tresillo so the grid never sits on the "and".
 * 4. Downbeat from tresillo shape, kick weight and harmony changes; then
 *    which bar starts the 32-count phrase, voted by the song's big section
 *    changes (drops, breaks) and its first bar of music.
 * 5. Loudness, per-phrase energy and a 16-step rhythm fingerprint for style.
 */
import type { TrackAnalysis, TrackStyleId } from '../types'

export const ANALYSIS_VERSION = 3

/** Kick-pulse tempo range. Every detected tempo is folded by octaves into it. */
const MIN_BPM = 61
const MAX_BPM = 122
/** Used when there is nothing to analyze (silence, very short input). */
const FALLBACK_BPM = 80
const LOUDNESS_FLOOR_DB = -100
const BEATS_PER_PHRASE = 16
/** Envelope frames per second (64 samples at 22050 Hz). */
const TARGET_FPS = 344.53125
/**
 * Delay between a kick's attack and the peak of our onset envelope, caused by
 * the band filters and envelope smoothing. Subtracted from beat times.
 * Measured on synthetic kicks (see analyzeTrack.test.ts).
 */
const ONSET_LATENCY_SEC = 0.0076

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

export function analyzeTrack(pcm: Float32Array, sampleRate: number): TrackAnalysis {
  if (!Number.isFinite(sampleRate) || sampleRate < 4000) {
    throw new Error(`Unsupported sample rate: ${sampleRate}`)
  }
  const durationSec = pcm.length / sampleRate
  const features = extractFeatures(pcm, sampleRate)
  const loudnessDb = integratedLoudness(features.blockPower)

  // Too short or effectively silent: nothing to lock onto.
  if (durationSec < 6 || loudnessDb < -60) {
    return fallbackAnalysis(durationSec, loudnessDb, features)
  }

  const onsets = onsetEnvelopes(features)
  const coarseBpm = coarseTempo(onsets.comb, features.fps)
  if (coarseBpm === null) return fallbackAnalysis(durationSec, loudnessDb, features)

  const bpm = refineTempo(onsets.comb, features, coarseBpm)
  const period = 60 / bpm
  const firstBeatSec = fixHalfBeat(onsets, features, period, beatPhase(onsets, features, period))
  const gridConfidence = gridConfidenceScore(onsets, features, period, firstBeatSec)

  const beats = beatFeatures(pcm, sampleRate, features, onsets, period, firstBeatSec, durationSec)
  const phrase = phraseAlignment(beats)
  const phraseStartSec = firstBeatSec + phrase.offset * period
  const phraseEnergy = phraseEnergies(features, phraseStartSec, period, durationSec)
  const fingerprint = rhythmFingerprint(beats, phrase.offset % 4)
  const styleGuess = classifyStyle(bpm, fingerprint, gridConfidence)
  const energy = energyScore(energyComponents(beats, loudnessDb, bpm))

  // Phrase uncertainty only nudges the score: a solid grid is still safe to
  // beat-match even when the "1" of the phrase is a guess.
  const confidence = gridConfidence * (0.8 + 0.2 * phrase.confidence)

  return {
    version: ANALYSIS_VERSION,
    durationSec: round(durationSec, 3),
    bpm: round(bpm, 2),
    firstBeatSec: round(firstBeatSec, 4),
    phraseStartSec: round(phraseStartSec, 4),
    confidence: round(clamp01(confidence), 3),
    loudnessDb: round(loudnessDb, 2),
    phraseEnergy: phraseEnergy.map((e) => round(e, 3)),
    style: styleGuess.style,
    styleConfidence: round(clamp01(styleGuess.confidence), 3),
    energy: round(energy, 3),
  }
}

function fallbackAnalysis(durationSec: number, loudnessDb: number, features: Features): TrackAnalysis {
  const period = 60 / FALLBACK_BPM
  return {
    version: ANALYSIS_VERSION,
    durationSec: round(durationSec, 3),
    bpm: FALLBACK_BPM,
    firstBeatSec: 0,
    phraseStartSec: 0,
    confidence: 0,
    loudnessDb: round(Math.max(LOUDNESS_FLOOR_DB, loudnessDb), 2),
    phraseEnergy: phraseEnergies(features, 0, period, durationSec).map((e) => round(e, 3)),
    style: 'social-zouk',
    styleConfidence: 0,
    energy: 0,
  }
}

// ---------------------------------------------------------------------------
// Step 1: one pass over the samples
// ---------------------------------------------------------------------------

interface Features {
  sampleRate: number
  hop: number
  fps: number
  /** Smoothed band power per frame. Frame k ends at sample (k + 1) * hop. */
  low: Float32Array
  mid: Float32Array
  high: Float32Array
  /** Mean K-weighted power per 100 ms block. */
  blockPower: Float64Array
  blockSec: number
}

class Biquad {
  private b0: number
  private b1: number
  private b2: number
  private a1: number
  private a2: number
  private x1 = 0
  private x2 = 0
  private y1 = 0
  private y2 = 0

  constructor(c: [number, number, number, number, number, number]) {
    const a0 = c[3]
    this.b0 = c[0] / a0
    this.b1 = c[1] / a0
    this.b2 = c[2] / a0
    this.a1 = c[4] / a0
    this.a2 = c[5] / a0
  }

  process(x: number): number {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2
    this.x2 = this.x1
    this.x1 = x
    this.y2 = this.y1
    this.y1 = y
    return y
  }
}

type Coefs = [number, number, number, number, number, number]

/** RBJ cookbook filters. Returns [b0, b1, b2, a0, a1, a2]. */
function lowpass(sr: number, f0: number, q = Math.SQRT1_2): Coefs {
  const w = (2 * Math.PI * Math.min(f0, sr * 0.45)) / sr
  const cos = Math.cos(w)
  const alpha = Math.sin(w) / (2 * q)
  return [(1 - cos) / 2, 1 - cos, (1 - cos) / 2, 1 + alpha, -2 * cos, 1 - alpha]
}

function highpass(sr: number, f0: number, q = Math.SQRT1_2): Coefs {
  const w = (2 * Math.PI * Math.min(f0, sr * 0.45)) / sr
  const cos = Math.cos(w)
  const alpha = Math.sin(w) / (2 * q)
  return [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2, 1 + alpha, -2 * cos, 1 - alpha]
}

function highShelf(sr: number, f0: number, gainDb: number, q: number): Coefs {
  const a = Math.pow(10, gainDb / 40)
  const w = (2 * Math.PI * f0) / sr
  const cos = Math.cos(w)
  const alpha = Math.sin(w) / (2 * q)
  const s = 2 * Math.sqrt(a) * alpha
  return [
    a * (a + 1 + (a - 1) * cos + s),
    -2 * a * (a - 1 + (a + 1) * cos),
    a * (a + 1 + (a - 1) * cos - s),
    a + 1 - (a - 1) * cos + s,
    2 * (a - 1 - (a + 1) * cos),
    a + 1 - (a - 1) * cos - s,
  ]
}

function extractFeatures(pcm: Float32Array, sr: number): Features {
  const hop = Math.max(1, Math.round(sr / TARGET_FPS))
  const fps = sr / hop
  const frames = Math.floor(pcm.length / hop)
  const low = new Float32Array(frames)
  const mid = new Float32Array(frames)
  const high = new Float32Array(frames)

  // Kick band, snare / rimshot body, hats and shakers.
  const lowA = new Biquad(lowpass(sr, 140))
  const lowB = new Biquad(lowpass(sr, 140))
  const midA = new Biquad(highpass(sr, 300))
  const midB = new Biquad(lowpass(sr, 2500))
  const highA = new Biquad(highpass(sr, Math.min(4000, sr * 0.3)))
  const highB = new Biquad(highpass(sr, Math.min(4000, sr * 0.3)))
  // ITU-R BS.1770 K-weighting, derived for this sample rate.
  const kShelf = new Biquad(highShelf(sr, 1681.974, 3.99984, 0.7071752))
  const kHigh = new Biquad(highpass(sr, 38.13547, 0.5003271))

  const aLow = Math.exp(-1 / (0.01 * sr))
  const aMid = Math.exp(-1 / (0.005 * sr))
  const aHigh = Math.exp(-1 / (0.003 * sr))
  let eLow = 0
  let eMid = 0
  let eHigh = 0

  const blockLen = Math.max(1, Math.round(sr * 0.1))
  const blockCount = Math.ceil(pcm.length / blockLen)
  const blockPower = new Float64Array(blockCount)
  let blockSum = 0
  let blockFill = 0
  let blockIndex = 0

  let frame = 0
  let inHop = 0
  for (let i = 0; i < pcm.length; i += 1) {
    const x = pcm[i]
    const l = lowB.process(lowA.process(x))
    const m = midB.process(midA.process(x))
    const h = highB.process(highA.process(x))
    eLow = aLow * eLow + (1 - aLow) * l * l
    eMid = aMid * eMid + (1 - aMid) * m * m
    eHigh = aHigh * eHigh + (1 - aHigh) * h * h

    const k = kHigh.process(kShelf.process(x))
    blockSum += k * k
    blockFill += 1
    if (blockFill === blockLen) {
      blockPower[blockIndex] = blockSum / blockLen
      blockIndex += 1
      blockSum = 0
      blockFill = 0
    }

    inHop += 1
    if (inHop === hop) {
      inHop = 0
      if (frame < frames) {
        low[frame] = eLow
        mid[frame] = eMid
        high[frame] = eHigh
      }
      frame += 1
    }
  }
  if (blockFill > 0) blockPower[blockIndex] = blockSum / blockFill

  return { sampleRate: sr, hop, fps, low, mid, high, blockPower, blockSec: blockLen / sr }
}

/** Time (s) of frame k, corrected for onset latency. */
function frameTime(features: Features, k: number): number {
  return ((k + 1) * features.hop) / features.sampleRate - ONSET_LATENCY_SEC
}

// ---------------------------------------------------------------------------
// Loudness
// ---------------------------------------------------------------------------

/** BS.1770-style gated loudness (dB, close to LUFS) from 100 ms block powers. */
function integratedLoudness(blockPower: Float64Array): number {
  const windows: number[] = []
  for (let i = 0; i + 4 <= blockPower.length; i += 1) {
    windows.push((blockPower[i] + blockPower[i + 1] + blockPower[i + 2] + blockPower[i + 3]) / 4)
  }
  if (windows.length === 0) {
    let sum = 0
    for (const p of blockPower) sum += p
    windows.push(blockPower.length > 0 ? sum / blockPower.length : 0)
  }
  const toDb = (p: number) => (p > 0 ? -0.691 + 10 * Math.log10(p) : -Infinity)
  const absGated = windows.filter((p) => toDb(p) > -70)
  if (absGated.length === 0) return LOUDNESS_FLOOR_DB
  const relGate = toDb(mean(absGated)) - 10
  const gated = absGated.filter((p) => toDb(p) > relGate)
  return Math.max(LOUDNESS_FLOOR_DB, toDb(mean(gated.length > 0 ? gated : absGated)))
}

// ---------------------------------------------------------------------------
// Step 2: onsets and tempo
// ---------------------------------------------------------------------------

interface Onsets {
  low: Float32Array
  mid: Float32Array
  high: Float32Array
  /** Weighted sum of the three, mean-normalized per band. */
  comb: Float32Array
}

/** Positive change of log band power over ~10 ms. */
function bandOnset(power: Float32Array, fps: number): Float32Array {
  const n = power.length
  const out = new Float32Array(n)
  let avg = 0
  for (let i = 0; i < n; i += 1) avg += power[i]
  avg = n > 0 ? avg / n : 0
  const floor = avg * 1e-3 + 1e-12
  const lag = Math.max(1, Math.round(0.01 * fps))
  const log = new Float32Array(n)
  for (let i = 0; i < n; i += 1) log[i] = Math.log(power[i] + floor)
  for (let i = lag; i < n; i += 1) {
    const d = log[i] - log[i - lag]
    out[i] = d > 0 ? d : 0
  }
  return out
}

function onsetEnvelopes(features: Features): Onsets {
  const low = bandOnset(features.low, features.fps)
  const mid = bandOnset(features.mid, features.fps)
  const high = bandOnset(features.high, features.fps)
  const n = low.length
  const ml = mean(low) || 1
  const mm = mean(mid) || 1
  const mh = mean(high) || 1
  const comb = new Float32Array(n)
  for (let i = 0; i < n; i += 1) {
    comb[i] = low[i] / ml + (0.6 * mid[i]) / mm + (0.4 * high[i]) / mh
  }
  return { low, mid, high, comb }
}

/**
 * Coarse kick-pulse tempo from the autocorrelation of the onset envelope.
 * Each candidate beat period in the kick-pulse octave is scored together with
 * its binary relatives (half, double, quadruple), which favors the right
 * metrical family over 3:2 look-alikes from the tresillo.
 */
function coarseTempo(comb: Float32Array, fps: number): number | null {
  const dec = 4
  const decFps = fps / dec
  const n = Math.floor(comb.length / dec)
  if (n < decFps * 4) return null
  const env = new Float64Array(n)
  for (let j = 0; j < n; j += 1) {
    let s = 0
    for (let d = 0; d < dec; d += 1) s += comb[j * dec + d]
    env[j] = s
  }
  const m = mean(env)
  for (let j = 0; j < n; j += 1) env[j] -= m

  const maxPeriod = 60 / MIN_BPM
  const maxLag = Math.min(n - 1, Math.ceil(4 * maxPeriod * decFps) + 2)
  const acf = new Float64Array(maxLag + 1)
  for (let lag = 0; lag <= maxLag; lag += 1) {
    let s = 0
    for (let j = lag; j < n; j += 1) s += env[j] * env[j - lag]
    acf[lag] = s / (n - lag)
  }
  if (acf[0] <= 0) return null
  for (let lag = maxLag; lag >= 0; lag -= 1) acf[lag] /= acf[0]

  const at = (x: number) => {
    if (x < 0 || x > maxLag) return 0
    const i = Math.floor(x)
    const f = x - i
    return i + 1 <= maxLag ? acf[i] * (1 - f) + acf[i + 1] * f : acf[i]
  }
  // Peak-picked lookup: tolerate one lag of error at the coarse resolution.
  const near = (x: number) => Math.max(at(x - 0.5), at(x), at(x + 0.5))
  const lo = (60 / MAX_BPM) * decFps
  const hi = maxPeriod * decFps
  let best = -Infinity
  let bestLag = 0
  for (let lag = lo; lag <= hi; lag += 0.25) {
    const s = near(lag) + 0.6 * near(2 * lag) + 0.4 * near(4 * lag) + 0.5 * near(lag / 2) + 0.25 * near(lag / 4)
    if (s > best) {
      best = s
      bestLag = lag
    }
  }
  if (!(bestLag > 0) || best <= 0) return null
  return foldBpm((60 * decFps) / bestLag)
}

function foldBpm(bpm: number): number {
  let b = bpm
  while (b >= MAX_BPM) b /= 2
  while (b < MIN_BPM) b *= 2
  return b
}

/**
 * Whole-track tempo fit: maximize the Fourier energy of the onset envelope at
 * the beat frequency and its 2nd and 4th harmonics (8th and 16th notes).
 * Over a full track this pins one constant tempo to a few hundredths of a BPM.
 */
function refineTempo(comb: Float32Array, features: Features, coarseBpm: number): number {
  // Downsample by 2 (about 172 frames/s) to halve the cost; plenty for 4x beat rate.
  const dec = 2
  const n = Math.floor(comb.length / dec)
  const env = new Float64Array(n)
  const times = new Float64Array(n)
  for (let j = 0; j < n; j += 1) {
    env[j] = comb[j * dec] + comb[j * dec + 1]
    times[j] = (frameTime(features, j * dec) + frameTime(features, j * dec + 1)) / 2
  }
  const m = mean(env)
  for (let j = 0; j < n; j += 1) env[j] -= m

  const score = (bpm: number) => harmonicEnergy(env, times, bpm / 60, [1, 2, 4], [1, 0.7, 0.5])
  let bestBpm = coarseBpm
  let bestScore = -Infinity
  const span = Math.max(1.2, coarseBpm * 0.015)
  for (let b = coarseBpm - span; b <= coarseBpm + span; b += 0.02) {
    const s = score(b)
    if (s > bestScore) {
      bestScore = s
      bestBpm = b
    }
  }
  // Fine pass.
  const fineStep = 0.002
  let center = bestBpm
  for (let b = center - 0.02; b <= center + 0.02 + 1e-9; b += fineStep) {
    const s = score(b)
    if (s > bestScore) {
      bestScore = s
      bestBpm = b
    }
  }
  center = bestBpm
  const sm = score(center - fineStep)
  const sp = score(center + fineStep)
  const denom = sm - 2 * bestScore + sp
  if (denom < 0) bestBpm = center + (0.5 * fineStep * (sm - sp)) / denom
  return foldBpm(bestBpm)
}

/** Sum over harmonics of |sum_k env[k] e^{-2 pi i h f t_k}|^2. */
function harmonicEnergy(
  env: Float64Array,
  times: Float64Array,
  freq: number,
  harmonics: number[],
  weights: number[],
): number {
  let total = 0
  for (let hi = 0; hi < harmonics.length; hi += 1) {
    const z = fourierAt(env, times, harmonics[hi] * freq, 0, env.length)
    total += weights[hi] * (z[0] * z[0] + z[1] * z[1])
  }
  return total
}

/**
 * Complex sum over k in [start, end) of env[k] e^{-2 pi i f t_k} for evenly
 * spaced t_k, using a rotating phasor (re-anchored every 1024 steps).
 */
function fourierAt(
  env: ArrayLike<number>,
  times: ArrayLike<number>,
  freq: number,
  start: number,
  end: number,
): [number, number] {
  if (end - start < 2) return [0, 0]
  const dt = times[start + 1] - times[start]
  const stepRe = Math.cos(-2 * Math.PI * freq * dt)
  const stepIm = Math.sin(-2 * Math.PI * freq * dt)
  let re = 0
  let im = 0
  let pRe = 0
  let pIm = 0
  for (let k = start; k < end; k += 1) {
    if ((k - start) % 1024 === 0) {
      const ph = -2 * Math.PI * freq * times[k]
      pRe = Math.cos(ph)
      pIm = Math.sin(ph)
    }
    const v = env[k]
    re += v * pRe
    im += v * pIm
    const nr = pRe * stepRe - pIm * stepIm
    pIm = pRe * stepIm + pIm * stepRe
    pRe = nr
  }
  return [re, im]
}

// ---------------------------------------------------------------------------
// Step 3: beat phase and grid confidence
// ---------------------------------------------------------------------------

const PHASE_BINS = 256

/** Onset envelope folded over one period into PHASE_BINS circular bins, smoothed. */
function foldOverPeriod(env: Float32Array, features: Features, period: number, start = 0, end = env.length): Float64Array {
  const hist = new Float64Array(PHASE_BINS)
  for (let k = start; k < end; k += 1) {
    const t = frameTime(features, k)
    let p = (t / period) % 1
    if (p < 0) p += 1
    hist[Math.floor(p * PHASE_BINS) % PHASE_BINS] += env[k]
  }
  // Circular Gaussian smoothing, sigma about 3 ms at 80 BPM.
  const sigma = Math.max(1, (0.003 / period) * PHASE_BINS)
  const radius = Math.ceil(sigma * 3)
  const kernel: number[] = []
  for (let d = -radius; d <= radius; d += 1) kernel.push(Math.exp((-d * d) / (2 * sigma * sigma)))
  const out = new Float64Array(PHASE_BINS)
  for (let i = 0; i < PHASE_BINS; i += 1) {
    let s = 0
    for (let d = -radius; d <= radius; d += 1) {
      s += hist[(i + d + PHASE_BINS) % PHASE_BINS] * kernel[d + radius]
    }
    out[i] = s
  }
  return out
}

/** Peak position (0..1 of a period) with parabolic interpolation. */
function circularPeak(hist: Float64Array): number {
  let best = 0
  for (let i = 1; i < hist.length; i += 1) if (hist[i] > hist[best]) best = i
  const n = hist.length
  const a = hist[(best - 1 + n) % n]
  const b = hist[best]
  const c = hist[(best + 1) % n]
  const denom = a - 2 * b + c
  const shift = denom < 0 ? (0.5 * (a - c)) / denom : 0
  return (((best + shift + 0.5) / n) % 1 + 1) % 1
}

function beatPhase(onsets: Onsets, features: Features, period: number): number {
  const low = foldOverPeriod(onsets.low, features, period)
  const comb = foldOverPeriod(onsets.comb, features, period)
  const lowMax = Math.max(...low) || 1
  const combMax = Math.max(...comb) || 1
  const mix = new Float64Array(PHASE_BINS)
  for (let i = 0; i < PHASE_BINS; i += 1) mix[i] = low[i] / lowMax + (0.35 * comb[i]) / combMax
  return circularPeak(mix) * period
}

/**
 * The kick fold can lock onto the "and" when bass notes hit between kicks.
 * The tresillo (hits on 16ths 0, 3 and 6 of each 2-beat cell) tells the two
 * apart: if the drums fit it much better half a beat later, move the grid.
 */
function fixHalfBeat(onsets: Onsets, features: Features, period: number, firstBeat: number): number {
  const mm = mean(onsets.mid) || 1
  const mh = mean(onsets.high) || 1
  const sums = new Float64Array(8)
  const counts = new Float64Array(8)
  for (let k = 0; k < onsets.mid.length; k += 1) {
    const pos = ((((frameTime(features, k) - firstBeat) / period) * 4) % 8 + 8) % 8
    const step = Math.round(pos) % 8
    if (Math.abs(pos - Math.round(pos)) >= 0.25) continue
    sums[step] += onsets.mid[k] / mm + onsets.high[k] / mh
    counts[step] += 1
  }
  const profile = Array.from(sums, (v, i) => (counts[i] > 0 ? v / counts[i] : 0))
  const avg = mean(profile) || 1
  const fit = (shift: number) => {
    let best = -Infinity
    for (const cell of [0, 4]) {
      const at = (d: number) => profile[(shift + cell + d) % 8]
      const hits = (at(0) + at(3) + at(6)) / 3
      const others = (at(1) + at(2) + at(5) + at(7)) / 4
      best = Math.max(best, (hits - others) / avg)
    }
    return best
  }
  const onBeat = fit(0)
  const offBeat = fit(2)
  return offBeat > 0.2 && offBeat > onBeat + 0.1 ? (firstBeat + period / 2) % period : firstBeat
}

/**
 * 0..1: how well one constant-tempo grid fits the whole track. Combines
 * pulse clarity (how peaked the kick band is when folded over one beat) with
 * stability (the share of 16-beat windows whose local kick position agrees
 * with the global grid, which catches drift and tempo changes).
 */
function gridConfidenceScore(onsets: Onsets, features: Features, period: number, firstBeat: number): number {
  const framesPerWindow = Math.max(8, Math.round(BEATS_PER_PHRASE * period * features.fps))
  const n = onsets.low.length
  const globalFold = foldOverPeriod(onsets.low, features, period)
  const peakiness = Math.max(...globalFold) / (mean(globalFold) || 1)
  const clarity = clamp01((peakiness - 1.8) / 3)

  const beatPhase = firstBeat / period
  const windows: { weight: number; offsetSec: number }[] = []
  for (let start = 0; start + framesPerWindow <= n; start += framesPerWindow) {
    const end = start + framesPerWindow
    let weight = 0
    for (let k = start; k < end; k += 1) weight += onsets.comb[k]
    const local = foldOverPeriod(onsets.low, features, period, start, end)
    let d = circularPeak(local) - beatPhase
    d -= Math.round(d)
    windows.push({ weight, offsetSec: d * period })
  }
  if (windows.length === 0) return 0
  const typical = median(windows.map((w) => w.weight))
  const active = windows.filter((w) => w.weight > typical * 0.25)
  if (active.length === 0) return 0
  let agree = 0
  let total = 0
  for (const w of active) {
    total += w.weight
    if (Math.abs(w.offsetSec) < 0.03) agree += w.weight
  }
  const stability = agree / total
  const coverage = active.length / windows.length
  return clamp01(stability * (0.3 + 0.7 * clarity) * (0.6 + 0.4 * coverage))
}

// ---------------------------------------------------------------------------
// Step 4: per-beat features, bar and phrase alignment
// ---------------------------------------------------------------------------

interface BeatFeatures {
  count: number
  /** Band power per beat in dB (low, mid, high, total). */
  lowDb: Float64Array
  midDb: Float64Array
  highDb: Float64Array
  fullDb: Float64Array
  /**
   * Onset strength per beat at the four 16th-note positions, per band:
   * index beat * 4 + step.
   */
  lowSteps: Float64Array
  midSteps: Float64Array
  highSteps: Float64Array
  /** Unit chroma vectors per beat (12 values each), zero when silent. */
  chroma: Float64Array
}

function beatFeatures(
  pcm: Float32Array,
  sr: number,
  features: Features,
  onsets: Onsets,
  period: number,
  firstBeat: number,
  durationSec: number,
): BeatFeatures {
  const count = Math.max(0, Math.floor((durationSec - firstBeat) / period))
  const lowDb = new Float64Array(count)
  const midDb = new Float64Array(count)
  const highDb = new Float64Array(count)
  const fullDb = new Float64Array(count)
  const lowSteps = new Float64Array(count * 4)
  const midSteps = new Float64Array(count * 4)
  const highSteps = new Float64Array(count * 4)
  const frames = features.low.length
  const toFrame = (t: number) => Math.round(((t + ONSET_LATENCY_SEC) * features.sampleRate) / features.hop - 1)
  const peakWin = Math.max(1, Math.round(0.025 * features.fps))

  for (let b = 0; b < count; b += 1) {
    const t = firstBeat + b * period
    const f0 = Math.max(0, toFrame(t))
    const f1 = Math.min(frames, toFrame(t + period))
    let l = 0
    let m = 0
    let h = 0
    for (let k = f0; k < f1; k += 1) {
      l += features.low[k]
      m += features.mid[k]
      h += features.high[k]
    }
    const len = Math.max(1, f1 - f0)
    lowDb[b] = powerDb(l / len)
    midDb[b] = powerDb(m / len)
    highDb[b] = powerDb(h / len)
    fullDb[b] = powerDb((l + m + h) / len)
    for (let s = 0; s < 4; s += 1) {
      const c = toFrame(t + (s * period) / 4)
      lowSteps[b * 4 + s] = windowMax(onsets.low, c - peakWin, c + peakWin)
      midSteps[b * 4 + s] = windowMax(onsets.mid, c - peakWin, c + peakWin)
      highSteps[b * 4 + s] = windowMax(onsets.high, c - peakWin, c + peakWin)
    }
  }
  // Clamp silent beats to a floor relative to the track so a silent intro
  // does not look like a 100 dB drop.
  for (const arr of [lowDb, midDb, highDb, fullDb]) {
    const floor = median(Array.from(arr)) - 30
    for (let b = 0; b < count; b += 1) arr[b] = Math.max(arr[b], floor)
  }
  const chroma = beatChroma(pcm, sr, period, firstBeat, count)
  return { count, lowDb, midDb, highDb, fullDb, lowSteps, midSteps, highSteps, chroma }
}

function beatChroma(pcm: Float32Array, sr: number, period: number, firstBeat: number, count: number): Float64Array {
  const size = nextPow2(Math.round(sr * 0.18))
  const fft = fftTables(size)
  const re = new Float64Array(size)
  const im = new Float64Array(size)
  const window = new Float64Array(size)
  for (let i = 0; i < size; i += 1) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size)
  // Pitch class per FFT bin over 110-1760 Hz, -1 outside.
  const pitchClass = new Int8Array(size / 2).fill(-1)
  for (let k = 1; k < size / 2; k += 1) {
    const f = (k * sr) / size
    if (f >= 110 && f <= 1760) pitchClass[k] = ((Math.round(12 * Math.log2(f / 440) + 69) % 12) + 12) % 12
  }
  const out = new Float64Array(count * 12)
  for (let b = 0; b < count; b += 1) {
    for (const frac of [0.25, 0.75]) {
      const center = Math.round((firstBeat + (b + frac) * period) * sr)
      const start = center - size / 2
      for (let i = 0; i < size; i += 1) {
        const idx = start + i
        re[i] = idx >= 0 && idx < pcm.length ? pcm[idx] * window[i] : 0
        im[i] = 0
      }
      fftInPlace(re, im, fft)
      for (let k = 1; k < size / 2; k += 1) {
        const pc = pitchClass[k]
        if (pc >= 0) out[b * 12 + pc] += Math.hypot(re[k], im[k])
      }
    }
    let norm = 0
    for (let c = 0; c < 12; c += 1) norm += out[b * 12 + c] ** 2
    norm = Math.sqrt(norm)
    if (norm > 1e-9) for (let c = 0; c < 12; c += 1) out[b * 12 + c] /= norm
  }
  return out
}

interface PhraseResult {
  /** Beat index (0..15) on the grid where the first full phrase starts. */
  offset: number
  confidence: number
}

/**
 * Scores the 16 possible phrase offsets. Bar-level cues pick the downbeat
 * (which of 4 beats is "1"); section changes pick which bar starts a phrase.
 * - Tresillo shape: beats 1 and 3 carry a hit on their last 16th (steps 3, 11)
 *   while beats 2 and 4 carry one on their middle 16th (steps 6, 14).
 * - Kick weight: the downbeat kick is the strongest in the bar.
 * - Harmony: chords change on the downbeat.
 * - Energy: drops, breaks and slams land on count 1 of a 32-count phrase.
 */
function phraseAlignment(beats: BeatFeatures): PhraseResult {
  const n = beats.count
  if (n < BEATS_PER_PHRASE * 2) return { offset: 0, confidence: 0 }

  // Tresillo parity, in [-1, 1] for phase 0 (beats 0 mod 2 are 1 / 3).
  let parity = 0
  let parityNorm = 0
  for (let b = 0; b < n; b += 1) {
    const late = beats.midSteps[b * 4 + 3] + beats.highSteps[b * 4 + 3]
    const middle = beats.midSteps[b * 4 + 2] + beats.highSteps[b * 4 + 2]
    const d = late - middle
    parity += b % 2 === 0 ? d : -d
    parityNorm += Math.abs(d)
  }
  const tresillo = parityNorm > 0 ? parity / parityNorm : 0

  const kick = [0, 0, 0, 0]
  const kickCount = [0, 0, 0, 0]
  for (let b = 0; b < n; b += 1) {
    kick[b % 4] += beats.lowSteps[b * 4]
    kickCount[b % 4] += 1
  }
  const kickMean = kick.reduce((a, v) => a + v, 0) / Math.max(1, kickCount.reduce((a, v) => a + v, 0))
  const kickScore = kick.map((v, i) => (kickMean > 0 ? v / Math.max(1, kickCount[i]) / kickMean - 1 : 0))

  const harmony = [0, 0, 0, 0]
  const novelty = new Float64Array(n)
  for (let b = 2; b < n - 2; b += 1) {
    harmony[b % 4] += chromaChange(beats.chroma, b)
    novelty[b] = energyNovelty(beats, b)
  }
  const harmonyMean = harmony.reduce((a, v) => a + v, 0) / 4
  const harmonyScore = harmony.map((v) => (harmonyMean > 0 ? v / harmonyMean - 1 : 0))

  const energy = new Float64Array(BEATS_PER_PHRASE)
  for (let b = 0; b < n; b += 1) energy[b % BEATS_PER_PHRASE] += novelty[b]
  const energyMean = mean(energy)
  const energyScore = Array.from(energy, (v) => (energyMean > 0 ? v / energyMean - 1 : 0))

  const totals: number[] = []
  for (let o = 0; o < BEATS_PER_PHRASE; o += 1) {
    const bar = o % 4
    const parityTerm = bar % 2 === 0 ? tresillo : -tresillo
    totals.push(1.0 * parityTerm + 1.5 * kickScore[bar] + 1.0 * harmonyScore[bar] + 0.5 * energyScore[o])
  }
  // Downbeat: the best of the 16 offsets, taken mod 4 (bar-level cues decide it).
  let best = 0
  for (let o = 1; o < BEATS_PER_PHRASE; o += 1) if (totals[o] > totals[best]) best = o
  const downbeat = best % 4
  const barTotals = [0, 1, 2, 3].map((d) => Math.max(totals[d], totals[d + 4], totals[d + 8], totals[d + 12]))
  const sortedBar = [...barTotals].sort((a, b) => b - a)
  const downbeatConfidence = clamp01(1 - Math.exp(-(sortedBar[0] - sortedBar[1]) / 0.3))

  // Phrase: which bar is count 1, voted by the song's section changes.
  const votes = phraseBarVotes(beats, downbeat)
  let bar = 0
  for (let q = 1; q < 4; q += 1) if (votes[q] > votes[bar]) bar = q
  const sortedVotes = [...votes].sort((a, b) => b - a)
  const phraseConfidence = sortedVotes[0] > 0 ? clamp01((sortedVotes[0] - sortedVotes[1]) / sortedVotes[0]) : 0
  return { offset: downbeat + 4 * bar, confidence: downbeatConfidence * (0.5 + 0.5 * phraseConfidence) }
}

/**
 * Votes (one per bar of the 4-bar phrase) for which bar starts the phrase.
 * Like DJ phrase analysis: big changes between 2-bar blocks (drops, breaks,
 * new sections) are peak-picked, and each peak votes for its bar with its
 * strength. The first bar of music also votes, since songs start on a phrase.
 */
/** Chroma change (0..1) counts like this many dB of level change. */
const CHROMA_NOVELTY_WEIGHT = 10

function phraseBarVotes(beats: BeatFeatures, downbeat: number): number[] {
  const votes = [0, 0, 0, 0]
  const bars = Math.floor((beats.count - downbeat) / 4)
  if (bars < 8) return votes
  const bands: [Float64Array, number][] = [
    [beats.lowDb, 1],
    [beats.midDb, 0.6],
    [beats.highDb, 0.4],
  ]
  const level = new Float64Array(bars * 3)
  const chroma = new Float64Array(bars * 12)
  for (let j = 0; j < bars; j += 1) {
    for (let k = 0; k < 4; k += 1) {
      const b = downbeat + j * 4 + k
      bands.forEach(([db], i) => (level[j * 3 + i] += db[b] / 4))
      for (let c = 0; c < 12; c += 1) chroma[j * 12 + c] += beats.chroma[b * 12 + c]
    }
  }
  const novelty = new Float64Array(bars)
  for (let j = 2; j + 1 < bars; j += 1) {
    let total = 0
    bands.forEach(([, w], i) => {
      const before = (level[(j - 2) * 3 + i] + level[(j - 1) * 3 + i]) / 2
      const after = (level[j * 3 + i] + level[(j + 1) * 3 + i]) / 2
      total += w * Math.min(20, Math.abs(after - before))
    })
    let dot = 0
    let na = 0
    let nb = 0
    for (let c = 0; c < 12; c += 1) {
      const a = chroma[(j - 2) * 12 + c] + chroma[(j - 1) * 12 + c]
      const z = chroma[j * 12 + c] + chroma[(j + 1) * 12 + c]
      dot += a * z
      na += a * a
      nb += z * z
    }
    if (na > 1e-9 && nb > 1e-9) total += CHROMA_NOVELTY_WEIGHT * (1 - dot / Math.sqrt(na * nb))
    novelty[j] = total
  }
  const inner = Array.from(novelty.subarray(2, bars - 1))
  const sorted = [...inner].sort((a, b) => a - b)
  const threshold = sorted[Math.floor(sorted.length * 0.75)] ?? 0
  const base = median(inner)
  for (let j = 2; j + 1 < bars; j += 1) {
    const v = novelty[j]
    if (v >= threshold && v >= novelty[j - 1] && v >= novelty[j + 1]) votes[j % 4] += v - base
  }
  // First bar of music: within 12 dB of the track's typical level.
  const typical = median(Array.from(beats.fullDb))
  for (let j = 0; j < bars; j += 1) {
    let full = 0
    for (let k = 0; k < 4; k += 1) full += beats.fullDb[downbeat + j * 4 + k] / 4
    if (full >= typical - 12) {
      const peakSum = votes.reduce((a, v) => a + v, 0)
      votes[j % 4] += 0.5 * (peakSum / 4 || 1)
      break
    }
  }
  return votes
}

/** 1 - cosine similarity of mean chroma over the two beats before and after b. */
function chromaChange(chroma: Float64Array, b: number): number {
  let dot = 0
  let na = 0
  let nb = 0
  for (let c = 0; c < 12; c += 1) {
    const a = chroma[(b - 2) * 12 + c] + chroma[(b - 1) * 12 + c]
    const z = chroma[b * 12 + c] + chroma[(b + 1) * 12 + c]
    dot += a * z
    na += a * a
    nb += z * z
  }
  if (na < 1e-9 || nb < 1e-9) return 0
  return 1 - dot / Math.sqrt(na * nb)
}

/** dB change into beat b: slams (positive jumps) plus bar-to-bar section changes. */
function energyNovelty(beats: BeatFeatures, b: number): number {
  let total = 0
  const bands: [Float64Array, number][] = [
    [beats.lowDb, 1],
    [beats.midDb, 0.6],
    [beats.highDb, 0.4],
  ]
  for (const [db, w] of bands) {
    const jump = db[b] - Math.max(db[b - 1], db[b - 2])
    let before = 0
    let after = 0
    let nBefore = 0
    let nAfter = 0
    for (let d = 1; d <= 4; d += 1) {
      if (b - d >= 0) {
        before += db[b - d]
        nBefore += 1
      }
      if (b + d - 1 < db.length) {
        after += db[b + d - 1]
        nAfter += 1
      }
    }
    const section = Math.abs(after / Math.max(1, nAfter) - before / Math.max(1, nBefore))
    total += w * (Math.min(20, Math.max(0, jump)) + Math.min(20, section))
  }
  return total
}

// ---------------------------------------------------------------------------
// Step 5: phrase energy, rhythm fingerprint and style
// ---------------------------------------------------------------------------

function phraseEnergies(features: Features, phraseStart: number, period: number, durationSec: number): number[] {
  const phraseLen = period * BEATS_PER_PHRASE
  const out: number[] = []
  const blocks = features.blockPower
  for (let t = phraseStart; t < durationSec - 1e-6; t += phraseLen) {
    const b0 = Math.max(0, Math.floor(t / features.blockSec))
    const b1 = Math.min(blocks.length, Math.ceil(Math.min(durationSec, t + phraseLen) / features.blockSec))
    let sum = 0
    for (let i = b0; i < b1; i += 1) sum += blocks[i]
    out.push(b1 > b0 ? Math.sqrt(sum / (b1 - b0)) : 0)
  }
  const max = Math.max(0, ...out)
  return max > 0 ? out.map((e) => e / max) : out.map(() => 0)
}

/** Mean onset strength per 16th-note step of the bar (16 values per band, max-normalized). */
interface Fingerprint {
  low: number[]
  mid: number[]
  high: number[]
}

function rhythmFingerprint(beats: BeatFeatures, downbeat: number): Fingerprint {
  const low = Array.from({ length: 16 }, () => 0)
  const mid = Array.from({ length: 16 }, () => 0)
  const high = Array.from({ length: 16 }, () => 0)
  // Only bars at or above the track's median level, so breaks do not dilute the groove.
  const level = median(Array.from(beats.fullDb))
  for (let b = 0; b < beats.count; b += 1) {
    if (beats.fullDb[b] < level - 3) continue
    const beatInBar = (((b - downbeat) % 4) + 4) % 4
    for (let s = 0; s < 4; s += 1) {
      const step = beatInBar * 4 + s
      low[step] += beats.lowSteps[b * 4 + s]
      mid[step] += beats.midSteps[b * 4 + s]
      high[step] += beats.highSteps[b * 4 + s]
    }
  }
  const norm = (v: number[]) => {
    const max = Math.max(...v)
    return max > 0 ? v.map((x) => x / max) : v
  }
  return { low: norm(low), mid: norm(mid), high: norm(high) }
}

interface StyleProfile {
  id: TrackStyleId
  /** Kick-pulse sweet spot, from tempo.sweetSpot in src/styles/zoukLambada.ts. */
  sweetSpot: [number, number]
}

const STYLE_PROFILES: StyleProfile[] = [
  { id: 'lyrical-flow', sweetSpot: [62, 74] },
  { id: 'club-zouk', sweetSpot: [70, 80] },
  { id: 'social-zouk', sweetSpot: [76, 88] },
  // Registry sweet spot is 78-92; widened because R&B and reggaeton crossovers
  // in real libraries run up to ~117 kick-pulse BPM.
  { id: 'urban-rnb', sweetSpot: [74, 115] },
  { id: 'cabo-lambada', sweetSpot: [84, 92] },
  { id: 'classic-lambada', sweetSpot: [88, 102] },
]

/** Rhythm traits from the fingerprint, each 0..1. */
interface RhythmTraits {
  /** Mid/high hits on the 3-3-2 positions (steps 3, 6, 11, 14) vs the other off-beats. */
  tresillo: number
  /**
   * Lambada / Cabo shape in the highs: bright on beats 1 and 3 (steps 0, 8),
   * quiet on beats 2 and 4 (steps 4, 12) so the 3-3-2 pops.
   */
  lambada: number
  /** R&B clap or snare on beats 2 and 4 in the highs. */
  backbeat: number
  /** Snare on beat 3 only (step 8) with little tresillo: half-time R&B feel. */
  halfTime: number
}

function rhythmTraits(fp: Fingerprint): RhythmTraits {
  const avg = (v: number[], steps: number[]) => steps.reduce((a, s) => a + v[s], 0) / steps.length
  const mh = fp.mid.map((v, i) => (v + fp.high[i]) / 2)
  const tresSteps = [3, 6, 11, 14]
  const tresillo = clamp01((avg(mh, tresSteps) - avg(mh, [1, 2, 5, 7, 9, 10, 13, 15])) / 0.4)
  const hiTres = avg(fp.high, tresSteps)
  const hiBack = avg(fp.high, [4, 12])
  const hiDown = avg(fp.high, [0, 8])
  // Measured averages: FarzadLamba highs on 4/12 at ~0.6 of the tresillo hits
  // and 0/8 at ~1.8x the 4/12 hits; DJ Vini remixes ~1.0 and ~0.7.
  const backRatio = hiTres > 0 ? hiBack / hiTres : 1
  const downRatio = hiBack > 0 ? hiDown / hiBack : 2
  const lambada = clamp01(0.5 * ((1.1 - backRatio) / 0.5) + 0.5 * ((downRatio - 0.8) / 0.8))
  const backbeat = clamp01((backRatio - 0.6) / 0.5)
  const midBack = avg(fp.mid, [4, 12])
  const halfTime = clamp01((fp.mid[8] - midBack) / 0.4) * (1 - tresillo)
  return { tresillo, lambada, backbeat, halfTime }
}

function classifyStyle(bpm: number, fp: Fingerprint, gridConfidence: number): { style: TrackStyleId; confidence: number } {
  const { tresillo, lambada, backbeat, halfTime } = rhythmTraits(fp)
  const tempoFit = (range: [number, number]) => {
    const [lo, hi] = range
    const dist = bpm < lo ? lo - bpm : bpm > hi ? bpm - hi : 0
    return Math.exp(-(dist * dist) / (2 * 4 * 4))
  }
  const drums = clamp01(gridConfidence / 0.6)
  const fast = clamp01((bpm - 90) / 10)
  const rhythm: Record<TrackStyleId, number> = {
    // Slow and sparse: little drum drive, little tresillo.
    'lyrical-flow': 0.5 * (1 - drums) + 0.5 * (1 - tresillo),
    // Tresillo plus an R&B clap on 2 and 4.
    'club-zouk': 0.5 * tresillo + 0.5 * backbeat,
    // Tresillo groove without strong clap or Lambada shape.
    'social-zouk': 0.6 * tresillo + 0.2 * (1 - lambada) + 0.2 * (1 - backbeat),
    // Backbeat or half-time without much tresillo (R&B, reggaeton crossovers).
    'urban-rnb': 0.5 * (1 - tresillo) + 0.5 * Math.max(halfTime, backbeat),
    // Pure 3-3-2 with quiet 2 and 4.
    'cabo-lambada': 0.5 * tresillo + 0.5 * lambada,
    // Same shape, faster drive.
    'classic-lambada': 0.4 * tresillo + 0.3 * lambada + 0.3 * fast,
  }
  const scored = STYLE_PROFILES.map((p) => ({ id: p.id, score: tempoFit(p.sweetSpot) * (0.3 + rhythm[p.id]) }))
  scored.sort((a, b) => b.score - a.score)
  const best = scored[0]
  const second = scored[1]
  const margin = best.score > 0 ? (best.score - second.score) / best.score : 0
  return { style: best.id, confidence: clamp01((0.35 + margin) * (0.5 + 0.5 * drums)) }
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

interface FftTables {
  size: number
  cos: Float64Array
  sin: Float64Array
  rev: Uint32Array
}

const fftCache = new Map<number, FftTables>()

function fftTables(size: number): FftTables {
  const cached = fftCache.get(size)
  if (cached) return cached
  const cos = new Float64Array(size / 2)
  const sin = new Float64Array(size / 2)
  for (let i = 0; i < size / 2; i += 1) {
    cos[i] = Math.cos((-2 * Math.PI * i) / size)
    sin[i] = Math.sin((-2 * Math.PI * i) / size)
  }
  const bits = Math.round(Math.log2(size))
  const rev = new Uint32Array(size)
  for (let i = 0; i < size; i += 1) {
    let r = 0
    for (let b = 0; b < bits; b += 1) r |= ((i >> b) & 1) << (bits - 1 - b)
    rev[i] = r
  }
  const tables = { size, cos, sin, rev }
  fftCache.set(size, tables)
  return tables
}

/** Iterative radix-2 FFT, in place. */
function fftInPlace(re: Float64Array, im: Float64Array, t: FftTables): void {
  const n = t.size
  for (let i = 0; i < n; i += 1) {
    const j = t.rev[i]
    if (j > i) {
      const tr = re[i]
      re[i] = re[j]
      re[j] = tr
      const ti = im[i]
      im[i] = im[j]
      im[j] = ti
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1
    const step = n / len
    for (let i = 0; i < n; i += len) {
      for (let j = 0; j < half; j += 1) {
        const wr = t.cos[j * step]
        const wi = t.sin[j * step]
        const a = i + j
        const b = a + half
        const xr = re[b] * wr - im[b] * wi
        const xi = re[b] * wi + im[b] * wr
        re[b] = re[a] - xr
        im[b] = im[a] - xi
        re[a] += xr
        im[a] += xi
      }
    }
  }
}

function nextPow2(n: number): number {
  let p = 1
  while (p < n) p <<= 1
  return p
}

function windowMax(arr: Float32Array, from: number, to: number): number {
  let m = 0
  for (let k = Math.max(0, from); k <= Math.min(arr.length - 1, to); k += 1) if (arr[k] > m) m = arr[k]
  return m
}

function powerDb(p: number): number {
  return 10 * Math.log10(p + 1e-12)
}

function mean(arr: ArrayLike<number>): number {
  if (arr.length === 0) return 0
  let s = 0
  for (let i = 0; i < arr.length; i += 1) s += arr[i]
  return s / arr.length
}

function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function clamp01(x: number): number {
  return Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0
}

function round(x: number, digits: number): number {
  const f = 10 ** digits
  return Math.round(x * f) / f
}

export interface EnergyComponents {
  loudnessDb: number
  /** Mean percussive onset strength per 16th step (mid + high bands). */
  density: number
  /** Median high-band level above the low band, in dB. */
  brightnessDb: number
  bpm: number
}

/** Raw ingredients of perceived dance energy. Scale-free, so tracks compare. */
export function energyComponents(beats: BeatFeatures, loudnessDb: number, bpm: number): EnergyComponents {
  let density = 0
  const steps = beats.count * 4
  for (let i = 0; i < steps; i += 1) density += beats.midSteps[i] + beats.highSteps[i]
  const brightness: number[] = []
  for (let b = 0; b < beats.count; b += 1) brightness.push(beats.highDb[b] - beats.lowDb[b])
  return {
    loudnessDb,
    density: steps > 0 ? density / steps / 2 : 0,
    brightnessDb: brightness.length > 0 ? median(brightness) : -30,
    bpm,
  }
}

/** 0..1 dance energy: how driving and busy a track feels. Only its order matters. */
export function energyScore(c: EnergyComponents): number {
  const z =
    ENERGY_WEIGHTS.loudness * ((c.loudnessDb - ENERGY_CENTER.loudnessDb) / ENERGY_SCALE.loudnessDb) +
    ENERGY_WEIGHTS.density * ((c.density - ENERGY_CENTER.density) / ENERGY_SCALE.density) +
    ENERGY_WEIGHTS.brightness * ((c.brightnessDb - ENERGY_CENTER.brightnessDb) / ENERGY_SCALE.brightnessDb) +
    ENERGY_WEIGHTS.bpm * ((c.bpm - ENERGY_CENTER.bpm) / ENERGY_SCALE.bpm)
  return clamp01(1 / (1 + Math.exp(-z)))
}

// Calibrated on ~50 tracks from the DJ Vini, FarzadZouk, FarzadLamba and Ethnic Zouk
// folders so the library median lands near 0.5.
const ENERGY_WEIGHTS = { loudness: 0.3, density: 0.4, brightness: 0.1, bpm: 0.2 }
const ENERGY_CENTER = { loudnessDb: -11, density: 1.75, brightnessDb: -15, bpm: 85 }
const ENERGY_SCALE = { loudnessDb: 2.5, density: 0.45, brightnessDb: 5, bpm: 10 }
