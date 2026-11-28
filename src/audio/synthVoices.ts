import type { SoundKitProfile } from '../types/music'

const noiseBufferCache = new WeakMap<BaseAudioContext, AudioBuffer>()

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

function getNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const existing = noiseBufferCache.get(ctx)
  if (existing) {
    return existing
  }
  const length = Math.floor(ctx.sampleRate * 2)
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  let seed = 0x9e3779b9
  for (let i = 0; i < length; i += 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0
    data[i] = (seed / 0xffffffff) * 2 - 1
  }
  noiseBufferCache.set(ctx, buffer)
  return buffer
}

function createWarmSaturationCurve(drive: number): Float32Array<ArrayBuffer> {
  const samples = 256
  const buffer = new ArrayBuffer(samples * Float32Array.BYTES_PER_ELEMENT)
  const curve = new Float32Array(buffer)
  for (let i = 0; i < samples; i += 1) {
    const x = (i * 2) / (samples - 1) - 1
    curve[i] = Math.tanh(x * drive) / Math.tanh(drive)
  }
  return curve
}

const SOFT_DRIVE_CURVE = createWarmSaturationCurve(1.55)
const SUB_DRIVE_CURVE = createWarmSaturationCurve(1.25)

interface ChokedVoice {
  gain: GainNode
  oscillators: OscillatorNode[]
  endTime: number
}

export class SynthEngine {
  private readonly ctx: AudioContext
  private readonly mixBus: GainNode
  private readonly highPercBus: BiquadFilterNode
  private readonly compressor: DynamicsCompressorNode
  private readonly limiter: DynamicsCompressorNode
  private readonly masterGain: GainNode
  private readonly padDuckGain: GainNode
  private readonly noiseBuffer: AudioBuffer
  private activeSub: ChokedVoice | null = null
  private activeBass: ChokedVoice | null = null
  private noiseCursor = 0

  constructor(ctx: AudioContext) {
    this.ctx = ctx
    this.noiseBuffer = getNoiseBuffer(ctx)

    this.mixBus = ctx.createGain()
    this.mixBus.gain.setValueAtTime(0.68, ctx.currentTime)

    // Shared high-percussion band-shaping bus to avoid allocating 3 filters on every hat/shaker hit
    this.highPercBus = ctx.createBiquadFilter()
    this.highPercBus.type = 'highpass'
    this.highPercBus.frequency.setValueAtTime(3600, ctx.currentTime)
    const highPercRolloff = ctx.createBiquadFilter()
    highPercRolloff.type = 'lowpass'
    highPercRolloff.frequency.setValueAtTime(10200, ctx.currentTime)
    this.highPercBus.connect(highPercRolloff)
    highPercRolloff.connect(this.mixBus)

    this.compressor = ctx.createDynamicsCompressor()
    this.compressor.threshold.setValueAtTime(-12, ctx.currentTime)
    this.compressor.knee.setValueAtTime(14, ctx.currentTime)
    this.compressor.ratio.setValueAtTime(3.5, ctx.currentTime)
    this.compressor.attack.setValueAtTime(0.003, ctx.currentTime)
    this.compressor.release.setValueAtTime(0.14, ctx.currentTime)

    this.limiter = ctx.createDynamicsCompressor()
    this.limiter.threshold.setValueAtTime(-1.5, ctx.currentTime)
    this.limiter.knee.setValueAtTime(2, ctx.currentTime)
    this.limiter.ratio.setValueAtTime(20, ctx.currentTime)
    this.limiter.attack.setValueAtTime(0.001, ctx.currentTime)
    this.limiter.release.setValueAtTime(0.06, ctx.currentTime)

    this.masterGain = ctx.createGain()
    this.masterGain.gain.setValueAtTime(0.85, ctx.currentTime)

    this.padDuckGain = ctx.createGain()
    this.padDuckGain.gain.setValueAtTime(1, ctx.currentTime)

    this.padDuckGain.connect(this.mixBus)
    this.mixBus.connect(this.compressor)
    this.compressor.connect(this.limiter)
    this.limiter.connect(this.masterGain)
    this.masterGain.connect(ctx.destination)
  }

  setMasterVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume))
    const now = this.ctx.currentTime
    this.masterGain.gain.cancelScheduledValues(now)
    this.masterGain.gain.setTargetAtTime(clamped * 0.92, now, 0.015)
  }

  silenceActiveTails(): void {
    const now = this.ctx.currentTime
    this.chokeVoice(this.activeSub, now)
    this.activeSub = null
    this.chokeVoice(this.activeBass, now)
    this.activeBass = null
  }

  duckPad(time: number, depth: number, releaseSec = 0.19): void {
    if (depth <= 0.01) return
    const clamped = Math.max(0, Math.min(0.85, depth))
    const minGain = Math.max(0.14, 1 - clamped)
    const param = this.padDuckGain.gain
    const start = Math.max(this.ctx.currentTime, time - 0.003)
    this.holdParamAt(param, start)
    param.linearRampToValueAtTime(minGain, start + 0.01)
    param.exponentialRampToValueAtTime(1, start + Math.max(0.05, releaseSec))
  }

  triggerKick(
    time: number,
    velocity: number,
    kit: SoundKitProfile,
    layerGain: number,
  ): void {
    const amp = velocity * layerGain * 0.96
    if (amp <= 0.002) return

    const osc = this.ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(kit.kickPitchStartHz, time)
    osc.frequency.exponentialRampToValueAtTime(kit.kickFreqHz, time + 0.042)
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(36, kit.kickFreqHz * 0.88),
      time + kit.kickDecaySec + 0.06,
    )

    const shaper = this.ctx.createWaveShaper()
    shaper.curve = SOFT_DRIVE_CURVE

    const gain = this.ctx.createGain()
    const totalDecay = kit.kickDecaySec + 0.075
    gain.gain.setValueAtTime(0.0001, time)
    gain.gain.linearRampToValueAtTime(amp, time + 0.0025)
    gain.gain.exponentialRampToValueAtTime(amp * 0.45, time + kit.kickDecaySec * 0.55)
    gain.gain.exponentialRampToValueAtTime(0.0001, time + totalDecay)

    osc.connect(shaper)
    shaper.connect(gain)
    gain.connect(this.mixBus)

    osc.onended = () => {
      gain.disconnect()
      shaper.disconnect()
    }
    osc.start(time)
    osc.stop(time + totalDecay + 0.02)

    // Clean subtle beater click for clarity on small speakers
    const clickOsc = this.ctx.createOscillator()
    clickOsc.type = 'triangle'
    clickOsc.frequency.setValueAtTime(1350, time)
    clickOsc.frequency.exponentialRampToValueAtTime(240, time + 0.012)

    const clickGain = this.ctx.createGain()
    clickGain.gain.setValueAtTime(0.0001, time)
    clickGain.gain.linearRampToValueAtTime(amp * 0.16, time + 0.0012)
    clickGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.014)

    clickOsc.connect(clickGain)
    clickGain.connect(this.mixBus)
    clickOsc.onended = () => {
      clickGain.disconnect()
    }
    clickOsc.start(time)
    clickOsc.stop(time + 0.018)
  }

  triggerSub(
    time: number,
    velocity: number,
    kit: SoundKitProfile,
    layerGain: number,
    freqHz?: number,
  ): void {
    const amp = velocity * layerGain * 0.58
    if (amp <= 0.002) return

    this.chokeVoice(this.activeSub, time)

    const fundamental = Math.max(40, Math.min(76, freqHz ?? kit.kickFreqHz))
    const osc = this.ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(fundamental * 1.14, time)
    osc.frequency.exponentialRampToValueAtTime(fundamental, time + 0.038)

    const shaper = this.ctx.createWaveShaper()
    shaper.curve = SUB_DRIVE_CURVE

    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(165, time)

    const gain = this.ctx.createGain()
    const tailSec = Math.max(0.11, kit.subTailSec * 2.15)
    gain.gain.setValueAtTime(0.0001, time)
    gain.gain.linearRampToValueAtTime(amp, time + 0.016)
    gain.gain.exponentialRampToValueAtTime(amp * 0.55, time + tailSec * 0.5)
    gain.gain.exponentialRampToValueAtTime(0.0001, time + tailSec)

    osc.connect(shaper)
    shaper.connect(lp)
    lp.connect(gain)
    gain.connect(this.mixBus)

    const stopTime = time + tailSec + 0.02
    osc.onended = () => {
      gain.disconnect()
      lp.disconnect()
      shaper.disconnect()
    }
    osc.start(time)
    osc.stop(stopTime)

    this.activeSub = { gain, oscillators: [osc], endTime: stopTime }
  }

  triggerRim(
    time: number,
    velocity: number,
    kit: SoundKitProfile,
    layerGain: number,
  ): void {
    const amp = velocity * layerGain * 0.48
    if (amp <= 0.002) return

    // Primary woody resonant body
    const osc1 = this.ctx.createOscillator()
    osc1.type = 'triangle'
    osc1.frequency.setValueAtTime(kit.rimFreqHz * 1.05, time)
    osc1.frequency.exponentialRampToValueAtTime(kit.rimFreqHz, time + 0.018)

    const osc2 = this.ctx.createOscillator()
    osc2.type = 'sine'
    osc2.frequency.setValueAtTime(kit.rimFreqHz * 1.58, time)

    const toneGain = this.ctx.createGain()
    toneGain.gain.setValueAtTime(0.0001, time)
    toneGain.gain.linearRampToValueAtTime(amp * 0.82, time + 0.0018)
    toneGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.036)

    const overtoneGain = this.ctx.createGain()
    overtoneGain.gain.setValueAtTime(0.0001, time)
    overtoneGain.gain.linearRampToValueAtTime(amp * 0.34, time + 0.0012)
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.022)

    osc1.connect(toneGain)
    osc2.connect(overtoneGain)
    toneGain.connect(this.mixBus)
    overtoneGain.connect(this.mixBus)

    osc1.start(time)
    osc2.start(time)
    osc1.stop(time + 0.042)
    osc2.stop(time + 0.028)

    // Bandpassed woody stick transient
    const noise = this.createNoiseSource()
    const bp = this.ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(kit.rimFreqHz * 1.45, time)
    bp.Q.setValueAtTime(3.0, time)

    const noiseGain = this.ctx.createGain()
    noiseGain.gain.setValueAtTime(0.0001, time)
    noiseGain.gain.linearRampToValueAtTime(amp * 0.52, time + 0.0012)
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.012)

    noise.connect(bp)
    bp.connect(noiseGain)
    noiseGain.connect(this.mixBus)

    noise.start(time, this.nextNoiseOffset(), 0.02)
  }

  triggerClap(
    time: number,
    velocity: number,
    kit: SoundKitProfile,
    layerGain: number,
  ): void {
    const amp = velocity * layerGain * 0.44
    if (amp <= 0.002) return

    const bp = this.ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(1280, time)
    bp.Q.setValueAtTime(1.4, time)

    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(kit.clapCutoffHz, time)

    bp.connect(lp)
    lp.connect(this.mixBus)

    // Three micro-staggered hand bursts + warm tail
    const offsets = [0, 0.009, 0.018]
    for (let i = 0; i < offsets.length; i += 1) {
      const burstTime = time + offsets[i]
      const src = this.createNoiseSource()
      const burstGain = this.ctx.createGain()
      burstGain.gain.setValueAtTime(0.0001, burstTime)
      burstGain.gain.linearRampToValueAtTime(amp * (0.72 + i * 0.1), burstTime + 0.0015)
      burstGain.gain.exponentialRampToValueAtTime(0.0001, burstTime + 0.022)

      src.connect(burstGain)
      burstGain.connect(bp)
      src.start(burstTime, this.nextNoiseOffset(), 0.03)
    }

    const tailStart = time + 0.024
    const tailSrc = this.createNoiseSource()
    const tailGain = this.ctx.createGain()
    tailGain.gain.setValueAtTime(0.0001, tailStart)
    tailGain.gain.linearRampToValueAtTime(amp * 0.85, tailStart + 0.003)
    tailGain.gain.exponentialRampToValueAtTime(0.0001, tailStart + 0.135)

    tailSrc.connect(tailGain)
    tailGain.connect(bp)
    tailSrc.start(tailStart, this.nextNoiseOffset(), 0.16)
  }

  triggerSnare(
    time: number,
    velocity: number,
    kit: SoundKitProfile,
    layerGain: number,
  ): void {
    const amp = velocity * layerGain * 0.42
    if (amp <= 0.002) return

    // Snare shell tone
    const osc = this.ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(205, time)
    osc.frequency.exponentialRampToValueAtTime(132, time + 0.045)

    const bodyGain = this.ctx.createGain()
    bodyGain.gain.setValueAtTime(0.0001, time)
    bodyGain.gain.linearRampToValueAtTime(amp * 0.55, time + 0.0015)
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.075)

    osc.connect(bodyGain)
    bodyGain.connect(this.mixBus)
    osc.start(time)
    osc.stop(time + 0.085)

    // Snare wires
    const noise = this.createNoiseSource()
    const hp = this.ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.setValueAtTime(1400, time)

    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(kit.clapCutoffHz, time)

    const noiseGain = this.ctx.createGain()
    noiseGain.gain.setValueAtTime(0.0001, time)
    noiseGain.gain.linearRampToValueAtTime(amp * 0.78, time + 0.002)
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.115)

    noise.connect(hp)
    hp.connect(lp)
    lp.connect(noiseGain)
    noiseGain.connect(this.mixBus)
    noise.start(time, this.nextNoiseOffset(), 0.13)
  }

  triggerHatClosed(
    time: number,
    velocity: number,
    kit: SoundKitProfile,
    layerGain: number,
  ): void {
    const amp = velocity * layerGain * 0.24
    if (amp <= 0.0015) return
    this.triggerFilteredNoiseHit(
      time,
      amp,
      kit.hatCenterHz,
      kit.hatRolloffHz,
      0.0015,
      0.036,
      1.35,
    )
  }

  triggerHatOpen(
    time: number,
    velocity: number,
    kit: SoundKitProfile,
    layerGain: number,
  ): void {
    const amp = velocity * layerGain * 0.22
    if (amp <= 0.0015) return
    this.triggerFilteredNoiseHit(
      time,
      amp,
      kit.hatCenterHz,
      kit.hatRolloffHz,
      0.003,
      0.19,
      1.15,
    )
  }

  triggerShaker(
    time: number,
    velocity: number,
    kit: SoundKitProfile,
    layerGain: number,
  ): void {
    const amp = velocity * layerGain * 0.19
    if (amp <= 0.0015) return
    this.triggerFilteredNoiseHit(
      time,
      amp,
      kit.hatCenterHz * 0.9,
      kit.hatRolloffHz * 0.88,
      0.008,
      0.052,
      1.8,
    )
  }

  triggerGuira(
    time: number,
    velocity: number,
    kit: SoundKitProfile,
    layerGain: number,
    isLong: boolean,
  ): void {
    const amp = velocity * layerGain * 0.23
    if (amp <= 0.0015) return

    const duration = isLong ? 0.105 : 0.044
    const src = this.createNoiseSource()

    const bp = this.ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(kit.hatCenterHz * 0.96, time)
    bp.Q.setValueAtTime(2.0, time)

    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(kit.hatRolloffHz, time)

    const env = this.ctx.createGain()
    env.gain.setValueAtTime(0.0001, time)
    env.gain.linearRampToValueAtTime(amp, time + 0.006)
    if (isLong) {
      // Subtle scrape ripple on long guira strokes
      env.gain.linearRampToValueAtTime(amp * 0.72, time + 0.032)
      env.gain.linearRampToValueAtTime(amp * 0.85, time + 0.055)
    }
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration)

    src.connect(bp)
    bp.connect(lp)
    lp.connect(env)
    env.connect(this.mixBus)

    src.start(time, this.nextNoiseOffset(), duration + 0.02)
  }

  triggerBass(
    time: number,
    velocity: number,
    midiNote: number,
    durationSec: number,
    kit: SoundKitProfile,
    layerGain: number,
  ): void {
    const amp = velocity * layerGain * 0.56
    if (amp <= 0.002) return

    this.chokeVoice(this.activeBass, time)

    const freq = midiToHz(midiNote)
    const noteDur = Math.max(0.09, Math.min(0.95, durationSec))

    const gain = this.ctx.createGain()
    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'

    const oscillators: OscillatorNode[] = []

    if (kit.bassCharacter === 'sub-808') {
      const subOsc = this.ctx.createOscillator()
      subOsc.type = 'sine'
      subOsc.frequency.setValueAtTime(freq, time)

      const harmOsc = this.ctx.createOscillator()
      harmOsc.type = 'triangle'
      harmOsc.frequency.setValueAtTime(freq * 2, time)

      const harmGain = this.ctx.createGain()
      harmGain.gain.setValueAtTime(0.18, time)

      filter.frequency.setValueAtTime(260, time)
      filter.Q.setValueAtTime(0.8, time)

      subOsc.connect(filter)
      harmOsc.connect(harmGain)
      harmGain.connect(filter)
      oscillators.push(subOsc, harmOsc)

      gain.gain.setValueAtTime(0.0001, time)
      gain.gain.linearRampToValueAtTime(amp, time + 0.012)
      gain.gain.exponentialRampToValueAtTime(amp * 0.65, time + noteDur * 0.55)
      gain.gain.exponentialRampToValueAtTime(0.0001, time + noteDur)
    } else if (kit.bassCharacter === 'tropical-pluck') {
      const triOsc = this.ctx.createOscillator()
      triOsc.type = 'triangle'
      triOsc.frequency.setValueAtTime(freq, time)

      const sawOsc = this.ctx.createOscillator()
      sawOsc.type = 'sawtooth'
      sawOsc.frequency.setValueAtTime(freq, time)

      const sawGain = this.ctx.createGain()
      sawGain.gain.setValueAtTime(0.32, time)

      filter.frequency.setValueAtTime(980, time)
      filter.frequency.exponentialRampToValueAtTime(250, time + 0.09)
      filter.Q.setValueAtTime(1.6, time)

      triOsc.connect(filter)
      sawOsc.connect(sawGain)
      sawGain.connect(filter)
      oscillators.push(triOsc, sawOsc)

      const pluckDur = Math.min(noteDur, 0.34)
      gain.gain.setValueAtTime(0.0001, time)
      gain.gain.linearRampToValueAtTime(amp, time + 0.005)
      gain.gain.exponentialRampToValueAtTime(amp * 0.42, time + 0.09)
      gain.gain.exponentialRampToValueAtTime(0.0001, time + pluckDur)
    } else if (kit.bassCharacter === 'rhodes-sub') {
      const fundOsc = this.ctx.createOscillator()
      fundOsc.type = 'sine'
      fundOsc.frequency.setValueAtTime(freq, time)

      const tineOsc = this.ctx.createOscillator()
      tineOsc.type = 'triangle'
      tineOsc.frequency.setValueAtTime(freq * 2, time)

      const tineGain = this.ctx.createGain()
      tineGain.gain.setValueAtTime(0.28, time)
      tineGain.gain.exponentialRampToValueAtTime(0.06, time + 0.14)

      filter.frequency.setValueAtTime(520, time)
      filter.frequency.exponentialRampToValueAtTime(220, time + 0.18)
      filter.Q.setValueAtTime(0.9, time)

      fundOsc.connect(filter)
      tineOsc.connect(tineGain)
      tineGain.connect(filter)
      oscillators.push(fundOsc, tineOsc)

      gain.gain.setValueAtTime(0.0001, time)
      gain.gain.linearRampToValueAtTime(amp * 0.94, time + 0.008)
      gain.gain.exponentialRampToValueAtTime(amp * 0.55, time + noteDur * 0.5)
      gain.gain.exponentialRampToValueAtTime(0.0001, time + noteDur)
    } else {
      // warm-synth
      const oscA = this.ctx.createOscillator()
      oscA.type = 'triangle'
      oscA.frequency.setValueAtTime(freq, time)

      const oscB = this.ctx.createOscillator()
      oscB.type = 'sawtooth'
      oscB.frequency.setValueAtTime(freq * 1.002, time)

      const sawGain = this.ctx.createGain()
      sawGain.gain.setValueAtTime(0.24, time)

      filter.frequency.setValueAtTime(460, time)
      filter.frequency.exponentialRampToValueAtTime(175, time + 0.16)
      filter.Q.setValueAtTime(1.1, time)

      oscA.connect(filter)
      oscB.connect(sawGain)
      sawGain.connect(filter)
      oscillators.push(oscA, oscB)

      gain.gain.setValueAtTime(0.0001, time)
      gain.gain.linearRampToValueAtTime(amp * 0.92, time + 0.01)
      gain.gain.exponentialRampToValueAtTime(amp * 0.58, time + noteDur * 0.5)
      gain.gain.exponentialRampToValueAtTime(0.0001, time + noteDur)
    }

    filter.connect(gain)
    gain.connect(this.mixBus)

    const stopTime = time + noteDur + 0.03
    const lastOsc = oscillators[oscillators.length - 1]
    if (lastOsc) {
      lastOsc.onended = () => {
        gain.disconnect()
        filter.disconnect()
      }
    }
    for (const osc of oscillators) {
      osc.start(time)
      osc.stop(stopTime)
    }

    this.activeBass = { gain, oscillators, endTime: stopTime }
  }

  triggerChord(
    time: number,
    velocity: number,
    midiNotes: readonly number[],
    durationSec: number,
    kit: SoundKitProfile,
    layerGain: number,
    energy: number,
    openFilter: boolean,
    warmHalfTime: boolean,
  ): void {
    const amp = velocity * layerGain * 0.24
    if (amp <= 0.002 || midiNotes.length === 0) return

    const filter = this.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    const energyScale = 0.68 + energy * 0.62
    let cutoff = kit.padCutoffHz * energyScale
    if (openFilter) {
      cutoff *= 1.65
    } else if (warmHalfTime) {
      cutoff *= 0.68
    }
    cutoff = Math.max(380, Math.min(4800, cutoff))

    const env = this.ctx.createGain()
    const perNoteGain = amp / Math.sqrt(midiNotes.length)
    const holdDur = Math.max(0.16, durationSec)

    if (kit.vibeCharacter === 'bright-stab') {
      const stabDur = Math.min(holdDur, 0.28)
      filter.frequency.setValueAtTime(cutoff * 1.45, time)
      filter.frequency.exponentialRampToValueAtTime(cutoff * 0.72, time + stabDur)
      filter.Q.setValueAtTime(1.1, time)

      env.gain.setValueAtTime(0.0001, time)
      env.gain.linearRampToValueAtTime(perNoteGain * 1.15, time + 0.008)
      env.gain.exponentialRampToValueAtTime(0.0001, time + stabDur)

      for (const midi of midiNotes) {
        const osc = this.ctx.createOscillator()
        osc.type = 'triangle'
        osc.frequency.setValueAtTime(midiToHz(midi), time)
        osc.connect(filter)
        osc.start(time)
        osc.stop(time + stabDur + 0.02)
      }
    } else if (kit.vibeCharacter === 'rhodes') {
      const rhodesDur = Math.min(holdDur, 1.35)
      filter.frequency.setValueAtTime(cutoff * 1.35, time)
      filter.frequency.exponentialRampToValueAtTime(cutoff * 0.78, time + 0.35)
      filter.Q.setValueAtTime(0.7, time)

      env.gain.setValueAtTime(0.0001, time)
      env.gain.linearRampToValueAtTime(perNoteGain * 1.05, time + 0.007)
      env.gain.exponentialRampToValueAtTime(perNoteGain * 0.45, time + 0.32)
      env.gain.exponentialRampToValueAtTime(0.0001, time + rhodesDur)

      for (const midi of midiNotes) {
        const freq = midiToHz(midi)
        const fund = this.ctx.createOscillator()
        fund.type = 'sine'
        fund.frequency.setValueAtTime(freq, time)

        const over = this.ctx.createOscillator()
        over.type = 'triangle'
        over.frequency.setValueAtTime(freq * 2, time)

        const overGain = this.ctx.createGain()
        overGain.gain.setValueAtTime(0.22, time)
        overGain.gain.exponentialRampToValueAtTime(0.03, time + 0.22)

        fund.connect(filter)
        over.connect(overGain)
        overGain.connect(filter)

        fund.start(time)
        over.start(time)
        fund.stop(time + rhodesDur + 0.03)
        over.stop(time + rhodesDur + 0.03)
      }
    } else {
      // lush-pad and airy-keys
      const padDur = Math.max(holdDur, 0.75)
      filter.frequency.setValueAtTime(
        openFilter ? cutoff * 0.75 : cutoff,
        time,
      )
      if (openFilter) {
        filter.frequency.exponentialRampToValueAtTime(cutoff * 1.35, time + padDur * 0.7)
      }
      filter.Q.setValueAtTime(0.8, time)

      const detunes = kit.vibeCharacter === 'airy-keys' ? [-3, 3] : [-5, 5]
      const wave: OscillatorType = kit.vibeCharacter === 'airy-keys' ? 'sine' : 'sawtooth'
      const waveScale = wave === 'sawtooth' ? 0.34 : 0.55
      const scaledPerNote = perNoteGain * waveScale

      env.gain.setValueAtTime(0.0001, time)
      env.gain.linearRampToValueAtTime(scaledPerNote * 0.92, time + 0.065)
      env.gain.linearRampToValueAtTime(scaledPerNote * 0.82, time + Math.max(0.08, padDur * 0.72))
      env.gain.exponentialRampToValueAtTime(0.0001, time + padDur)
      env.gain.linearRampToValueAtTime(0, time + padDur + 0.015)

      let lastOsc: OscillatorNode | null = null
      for (const midi of midiNotes) {
        const freq = midiToHz(midi)
        for (const cents of detunes) {
          const osc = this.ctx.createOscillator()
          osc.type = wave
          osc.frequency.setValueAtTime(freq, time)
          osc.detune.setValueAtTime(cents, time)
          osc.connect(filter)
          osc.start(time)
          osc.stop(time + padDur + 0.04)
          lastOsc = osc
        }
      }
      if (lastOsc) {
        lastOsc.onended = () => {
          env.disconnect()
          filter.disconnect()
        }
      }
    }

    filter.connect(env)
    env.connect(this.padDuckGain)
  }

  triggerRiser(time: number, durationSec: number, layerGain: number): void {
    const amp = layerGain * 0.24
    if (amp <= 0.002) return

    const dur = Math.max(0.25, durationSec)
    const src = this.createNoiseSource()
    src.loop = true

    const bp = this.ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(340, time)
    bp.frequency.exponentialRampToValueAtTime(4200, time + dur)
    bp.Q.setValueAtTime(2.6, time)

    const gain = this.ctx.createGain()
    gain.gain.setValueAtTime(0.0001, time)
    gain.gain.exponentialRampToValueAtTime(amp, time + dur * 0.92)
    gain.gain.linearRampToValueAtTime(0.0001, time + dur)

    src.connect(bp)
    bp.connect(gain)
    gain.connect(this.mixBus)

    src.start(time, 0, dur + 0.02)
  }

  triggerDropImpact(time: number, kit: SoundKitProfile, layerGain: number): void {
    const amp = layerGain * 0.62
    if (amp <= 0.002) return

    // Deep sub impact sweep
    const sub = this.ctx.createOscillator()
    sub.type = 'sine'
    sub.frequency.setValueAtTime(92, time)
    sub.frequency.exponentialRampToValueAtTime(36, time + 0.58)

    const subGain = this.ctx.createGain()
    subGain.gain.setValueAtTime(0.0001, time)
    subGain.gain.linearRampToValueAtTime(amp * 0.75, time + 0.006)
    subGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.64)

    sub.connect(subGain)
    subGain.connect(this.mixBus)
    sub.start(time)
    sub.stop(time + 0.68)

    // Soft filtered crash wash
    const crash = this.createNoiseSource()
    const hp = this.ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.setValueAtTime(3400, time)

    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(Math.min(9200, kit.hatRolloffHz), time)

    const crashGain = this.ctx.createGain()
    crashGain.gain.setValueAtTime(0.0001, time)
    crashGain.gain.linearRampToValueAtTime(amp * 0.34, time + 0.01)
    crashGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.95)

    crash.connect(hp)
    hp.connect(lp)
    lp.connect(crashGain)
    crashGain.connect(this.mixBus)
    crash.start(time, this.nextNoiseOffset(), 1.0)
  }

  triggerHitAndHold(
    time: number,
    kit: SoundKitProfile,
    chordNotes: readonly number[],
    boomGain: number,
    chickGain: number,
    vibeGain: number,
  ): void {
    this.triggerKick(time, 1.0, kit, Math.max(boomGain, 0.35))
    this.triggerClap(time, 0.95, kit, Math.max(chickGain, 0.35))
    if (vibeGain > 0.01 && chordNotes.length > 0) {
      this.triggerChord(
        time,
        0.95,
        chordNotes,
        0.2,
        { ...kit, vibeCharacter: 'bright-stab' },
        vibeGain,
        0.85,
        false,
        false,
      )
    }
  }

  triggerCue(time: number, kind: 'downbeat' | 'chick', layerGain: number): void {
    const amp = layerGain * (kind === 'downbeat' ? 0.36 : 0.22)
    if (amp <= 0.002) return

    const baseHz = kind === 'downbeat' ? 1120 : 780
    const decay = kind === 'downbeat' ? 0.042 : 0.028

    const osc1 = this.ctx.createOscillator()
    osc1.type = 'sine'
    osc1.frequency.setValueAtTime(baseHz, time)

    const osc2 = this.ctx.createOscillator()
    osc2.type = 'triangle'
    osc2.frequency.setValueAtTime(baseHz * 1.5, time)

    const g1 = this.ctx.createGain()
    g1.gain.setValueAtTime(0.0001, time)
    g1.gain.linearRampToValueAtTime(amp, time + 0.0015)
    g1.gain.exponentialRampToValueAtTime(0.0001, time + decay)

    const g2 = this.ctx.createGain()
    g2.gain.setValueAtTime(0.0001, time)
    g2.gain.linearRampToValueAtTime(amp * 0.28, time + 0.0012)
    g2.gain.exponentialRampToValueAtTime(0.0001, time + decay * 0.65)

    osc1.connect(g1)
    osc2.connect(g2)
    g1.connect(this.mixBus)
    g2.connect(this.mixBus)

    osc1.start(time)
    osc2.start(time)
    osc1.stop(time + decay + 0.01)
    osc2.stop(time + decay + 0.01)
  }

  private triggerFilteredNoiseHit(
    time: number,
    amp: number,
    centerHz: number,
    _rolloffHz: number,
    attackSec: number,
    decaySec: number,
    q: number,
  ): void {
    const src = this.createNoiseSource()

    const bp = this.ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.frequency.setValueAtTime(centerHz, time)
    bp.Q.setValueAtTime(q, time)

    const env = this.ctx.createGain()
    env.gain.setValueAtTime(0.0001, time)
    env.gain.linearRampToValueAtTime(amp, time + attackSec)
    env.gain.exponentialRampToValueAtTime(0.0001, time + attackSec + decaySec)

    src.connect(bp)
    bp.connect(env)
    env.connect(this.highPercBus)
    src.onended = () => {
      env.disconnect()
      bp.disconnect()
    }

    src.start(time, this.nextNoiseOffset(), attackSec + decaySec + 0.02)
  }

  private createNoiseSource(): AudioBufferSourceNode {
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    return src
  }

  private nextNoiseOffset(): number {
    this.noiseCursor = (this.noiseCursor + 0.137) % 1.4
    return this.noiseCursor
  }

  private holdParamAt(param: AudioParam, time: number): void {
    if (typeof param.cancelAndHoldAtTime === 'function') {
      param.cancelAndHoldAtTime(time)
    } else {
      param.cancelScheduledValues(time)
    }
  }

  private chokeVoice(voice: ChokedVoice | null, time: number): void {
    if (!voice) return
    const fadeStart = Math.max(this.ctx.currentTime, time - 0.016)
    if (fadeStart >= voice.endTime) return
    const fadeEnd = fadeStart + 0.016
    try {
      this.holdParamAt(voice.gain.gain, fadeStart)
      voice.gain.gain.linearRampToValueAtTime(0, fadeEnd)
      for (const osc of voice.oscillators) {
        osc.stop(fadeEnd + 0.008)
      }
    } catch {
      // Oscillator may already have stopped
    }
  }
}
