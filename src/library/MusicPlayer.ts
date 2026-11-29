import { createPlaybackContext, heardLatency } from '../audio/audioContext'
import { startBackgroundTimer, type BackgroundTimer } from '../audio/backgroundTimer'
import { getStyleById } from '../styles/registry'
import type { PlaybackTelemetry } from '../types/music'
import { loadAudio } from './db'
import {
  BEATS_PER_PHRASE,
  beatDuration,
  canBeatMatch,
  clampRate,
  countPosition,
  isPlayable,
  loudnessTrim,
  nextPhraseIndex,
  phraseTime,
  pickNextTrack,
  planCueTime,
  planMixOutIndex,
} from './mixPlan'
import { ANY_FILTER, filterTracks, libraryBands, matchesFilter, type MusicFilter } from './musicFilter'
import type { LibraryTrack, TrackAnalysis } from './types'

type PlayableTrack = LibraryTrack & { analysis: TrackAnalysis }

interface Deck {
  track: PlayableTrack
  el: HTMLAudioElement
  url: string
  source: MediaElementAudioSourceNode
  trim: GainNode
  fader: GainNode
}

interface Transition {
  incoming: Deck
  /** Outgoing track time where the blend starts (a phrase "1"). */
  mixAt: number
  /** Incoming track time that lands on mixAt. */
  cueAt: number
  matched: boolean
  started: boolean
  fadeStartedAt: number | null
  fadeEndsAt: number | null
  /** Smoothed phase error in beats (media clocks are a little jittery). */
  errEma: number
}

export interface MusicPlayerOptions {
  /** Which songs play. */
  filter: MusicFilter
  /** Groove style whose counting mode labels the counts. */
  styleId: string
  countingModeId: string
  /** Playback speed multiplier the dancer chose (1 = original tempo). */
  rate: number
  volume: number
}

export interface SongProgress {
  elapsedSec: number
  durationSec: number
  /** Song time where the blend into the next song starts. */
  mixAtSec: number
  /** Real seconds until that blend, at the current speed. */
  untilMixSec: number
  blending: boolean
}

export interface NowPlaying {
  title: string
  artist: string
  /** Original track BPM. */
  bpm: number
}

/** How long before the blend the next track is loaded, in seconds. */
const PRELOAD_SEC = 25
/** Incoming deck starts this many beats early (silent) so it can lock in. */
const LEAD_BEATS = 2
const TICK_MS = 25
/** Beat-phase error (s) ignored by the lock loop. */
const LOCK_DEADBAND_SEC = 0.004
/** Phase error (beats) above which the incoming deck jumps instead of drifting. */
const LOCK_JUMP_BEATS = 0.35
const MAX_NUDGE = 0.04
/** Rate glide speed after a blend, per second. */
const GLIDE_PER_SEC = 0.02
const HISTORY = 50

const IDLE_TELEMETRY: PlaybackTelemetry = {
  isPlaying: false,
  stepInBar: 0,
  barInPhrase: 0,
  phraseBars: 4,
  danceCountInPhrase: 1,
  danceCountInBar: 1,
  activeLabel: '',
  stepKind: 'rest',
  phase: 'groove',
  activeEvent: null,
  countsUntilEvent: null,
  queuedTrigger: null,
  pulseBoom: 0,
  pulseChick: 0,
  currentBpm: 0,
  totalBars: 0,
  stepProgress: 0,
  upcomingPhraseEvent: null,
  manualRemainingBars: 0,
}

function equalPowerCurve(fadeIn: boolean, steps = 64): Float32Array {
  const curve = new Float32Array(steps)
  for (let i = 0; i < steps; i += 1) {
    const x = i / (steps - 1)
    curve[i] = fadeIn ? Math.sin((x * Math.PI) / 2) : Math.cos((x * Math.PI) / 2)
  }
  return curve
}

export class MusicPlayer {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private current: Deck | null = null
  private transition: Transition | null = null
  private preparing = false
  /** Deck whose next track failed to load; it plays out and then hard-cuts. */
  private prepareFailedFor: Deck | null = null
  private timer: BackgroundTimer | null = null
  private paused = false
  private options: MusicPlayerOptions = {
    filter: ANY_FILTER,
    styleId: '',
    countingModeId: '',
    rate: 1,
    volume: 0.88,
  }
  private history: string[] = []
  private forcedMixAt: number | null = null
  private lastTelemetry: PlaybackTelemetry = IDLE_TELEMETRY
  private songClock: { el: HTMLAudioElement; raw: number; at: number } | null = null
  private getTracks: () => readonly LibraryTrack[] = () => []
  private onTrackChange: ((now: NowPlaying | null) => void) | null = null
  private onEmpty: (() => void) | null = null

  setTrackSource(getTracks: () => readonly LibraryTrack[]): void {
    this.getTracks = getTracks
  }

  setListeners(listeners: {
    onTrackChange?: (now: NowPlaying | null) => void
    onEmpty?: () => void
  }): void {
    this.onTrackChange = listeners.onTrackChange ?? null
    this.onEmpty = listeners.onEmpty ?? null
  }

  get isPlaying(): boolean {
    return this.current !== null && !this.paused
  }

  /** A song is loaded but on hold; resume() carries on from the same spot. */
  get isPaused(): boolean {
    return this.current !== null && this.paused
  }

  pause(): void {
    if (!this.current || this.paused) return
    this.paused = true
    this.timer?.stop()
    this.timer = null
    this.current.el.pause()
    if (this.transition?.started) this.transition.incoming.el.pause()
    // Freezes any blend fade mid-curve so it continues smoothly on resume.
    void this.ctx?.suspend()
  }

  async resume(): Promise<boolean> {
    const deck = this.current
    if (!deck || !this.paused) return false
    this.paused = false
    await this.ctx?.resume()
    const plays = [deck.el.play()]
    if (this.transition?.started) plays.push(this.transition.incoming.el.play())
    await Promise.all(plays)
    this.timer = startBackgroundTimer(() => this.tick(), TICK_MS)
    return true
  }

  /** Starts the first track. Resolves false when the style has no playable tracks. */
  async start(options: MusicPlayerOptions): Promise<boolean> {
    this.stop()
    this.options = { ...options }
    const ctx = this.ensureContext()
    if (ctx.state === 'suspended') await ctx.resume()

    const track = this.pick(null)
    if (!track) return false
    const deck = await this.createDeck(track)
    if (!deck) return false

    deck.el.currentTime = 0
    deck.fader.gain.value = 1
    deck.el.playbackRate = clampRate(this.options.rate)
    await deck.el.play()
    this.setCurrent(deck)
    this.timer = startBackgroundTimer(() => this.tick(), TICK_MS)
    return true
  }

  stop(): void {
    this.paused = false
    this.timer?.stop()
    this.timer = null
    if (this.transition) this.disposeDeck(this.transition.incoming)
    if (this.current) this.disposeDeck(this.current)
    this.transition = null
    this.current = null
    this.forcedMixAt = null
    this.preparing = false
    this.prepareFailedFor = null
    this.lastTelemetry = IDLE_TELEMETRY
    this.onTrackChange?.(null)
  }

  update(options: Partial<MusicPlayerOptions>): void {
    this.options = { ...this.options, ...options }
    if (this.master && options.volume !== undefined) this.master.gain.value = options.volume
    if (options.rate !== undefined && this.current && !this.transition?.started) {
      this.current.el.playbackRate = clampRate(this.options.rate)
    }
    // A new filter only moves on when the song playing no longer fits it.
    const current = this.current?.track
    if (options.filter && current) {
      const fits = matchesFilter(current, this.options.filter, libraryBands(this.getTracks()))
      if (!fits) this.skip()
    }
  }

  /** Blend into a new track at the next phrase "1". */
  skip(): void {
    const deck = this.current
    if (!deck || this.transition?.started) return
    if (this.transition) {
      this.disposeDeck(this.transition.incoming)
      this.transition = null
    }
    this.prepareFailedFor = null
    const a = deck.track.analysis
    const index = nextPhraseIndex(a, deck.el.currentTime, 2 * beatDuration(a) * LEAD_BEATS + 1)
    this.forcedMixAt = phraseTime(a, index)
  }

  /** Blend state for tests and debugging. */
  getDebugState(): { matched: boolean; fading: boolean; errorMs: number } | null {
    const t = this.transition
    if (!t?.started) return null
    const beat = beatDuration(t.incoming.track.analysis)
    return { matched: t.matched, fading: t.fadeStartedAt !== null, errorMs: t.errEma * beat * 1000 }
  }

  /** Where the current song is, in song seconds, and how long until the next blend. */
  getProgress(): SongProgress | null {
    const deck = this.current
    if (!deck) return null
    const elapsedSec = deck.el.currentTime
    const mixAtSec = this.transition?.mixAt ?? this.mixPoint(deck)
    const rate = Math.max(0.01, deck.el.playbackRate)
    return {
      elapsedSec,
      durationSec: deck.track.analysis.durationSec,
      mixAtSec,
      untilMixSec: Math.max(0, (mixAtSec - elapsedSec) / rate),
      blending: this.transition?.fadeStartedAt != null,
    }
  }

  getNowPlaying(): NowPlaying | null {
    const track = this.current?.track
    return track ? { title: track.title, artist: track.artist, bpm: track.analysis.bpm } : null
  }

  getTelemetry(): PlaybackTelemetry {
    const deck = this.current
    if (!deck || this.paused) {
      return { ...this.lastTelemetry, isPlaying: false, pulseBoom: 0, pulseChick: 0 }
    }

    const a = deck.track.analysis
    // The song position the dancer hears, which trails the decoder by the output latency.
    const lag = this.ctx ? heardLatency(this.ctx) * deck.el.playbackRate : 0
    const time = Math.max(0, this.smoothSongTime(deck) - lag)
    const pos = countPosition(a, time)
    const style = getStyleById(this.options.styleId)
    const mode =
      style.countingModes.find((m) => m.id === this.options.countingModeId) ?? style.countingModes[0]
    const isAccent = mode?.accentSteps.includes(pos.stepInBar) ?? false
    const isChick = mode?.chickSteps.includes(pos.stepInBar) ?? false
    const stepSec = beatDuration(a) / 4 / Math.max(0.01, deck.el.playbackRate)
    const sinceBeatSec = ((pos.stepInBar % 4) + pos.stepProgress) * stepSec
    const sinceStepSec = pos.stepProgress * stepSec

    this.lastTelemetry = {
      ...IDLE_TELEMETRY,
      isPlaying: true,
      stepInBar: pos.stepInBar,
      barInPhrase: pos.barInPhrase,
      danceCountInPhrase: pos.danceCountInPhrase,
      danceCountInBar: pos.danceCountInBar,
      activeLabel: mode?.stepLabels[pos.stepInBar] ?? '',
      stepKind: isAccent ? 'boom' : isChick ? 'chick' : 'rest',
      pulseBoom: Math.exp(-sinceBeatSec / 0.14),
      pulseChick: isChick ? Math.exp(-sinceStepSec / 0.11) : 0,
      currentBpm: a.bpm * deck.el.playbackRate,
      totalBars: Math.max(0, pos.absoluteBar),
      stepProgress: pos.stepProgress,
    }
    return this.lastTelemetry
  }

  /**
   * The song's currentTime only moves once per audio buffer, so the waveform stepped
   * instead of gliding. Carry the last reading forward by the time since it changed.
   */
  private smoothSongTime(deck: Deck): number {
    const raw = deck.el.currentTime
    const now = performance.now()
    const clock = this.songClock
    if (!clock || clock.el !== deck.el || clock.raw !== raw) {
      this.songClock = { el: deck.el, raw, at: now }
      return raw
    }
    // Capped so a stalled decoder never runs the visuals far ahead.
    const sinceSec = Math.min(0.25, (now - clock.at) / 1000)
    return raw + sinceSec * deck.el.playbackRate
  }

  private ensureContext(): AudioContext {
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = createPlaybackContext()
      this.master = this.ctx.createGain()
      this.master.connect(this.ctx.destination)
    }
    if (this.master) this.master.gain.value = this.options.volume
    return this.ctx
  }

  private pick(current: PlayableTrack | null): PlayableTrack | null {
    const candidates = filterTracks(this.getTracks(), this.options.filter)
    const track = pickNextTrack(
      candidates,
      this.history,
      current ? { id: current.id, bpm: current.analysis.bpm } : null,
    )
    return track && isPlayable(track) ? track : null
  }

  private async createDeck(track: PlayableTrack): Promise<Deck | null> {
    const ctx = this.ensureContext()
    const blob = await loadAudio(track.id).catch(() => null)
    if (!blob || !this.master) return null
    const url = URL.createObjectURL(blob)
    const el = new Audio()
    el.preload = 'auto'
    el.preservesPitch = true
    el.src = url
    const ready = await new Promise<boolean>((resolve) => {
      el.addEventListener('canplay', () => resolve(true), { once: true })
      el.addEventListener('error', () => resolve(false), { once: true })
      el.load()
    })
    if (!ready) {
      URL.revokeObjectURL(url)
      return null
    }
    const source = ctx.createMediaElementSource(el)
    const trim = ctx.createGain()
    trim.gain.value = loudnessTrim(track.analysis)
    const fader = ctx.createGain()
    fader.gain.value = 0
    source.connect(trim).connect(fader).connect(this.master)
    return { track, el, url, source, trim, fader }
  }

  private disposeDeck(deck: Deck): void {
    deck.el.pause()
    deck.el.removeAttribute('src')
    deck.el.load()
    deck.source.disconnect()
    deck.trim.disconnect()
    deck.fader.disconnect()
    URL.revokeObjectURL(deck.url)
  }

  private setCurrent(deck: Deck): void {
    this.current = deck
    this.history = [...this.history.filter((id) => id !== deck.track.id), deck.track.id].slice(-HISTORY)
    deck.el.onended = () => {
      if (this.current !== deck) return
      if (this.transition?.started) this.finishTransition()
      else void this.hardCut()
    }
    this.onTrackChange?.(this.getNowPlaying())
  }

  private mixPoint(deck: Deck): number {
    if (this.forcedMixAt !== null) return this.forcedMixAt
    return phraseTime(deck.track.analysis, planMixOutIndex(deck.track.analysis))
  }

  /** Fallback when a blend could not be prepared in time. */
  private async hardCut(): Promise<void> {
    const old = this.current
    const next = this.pick(old?.track ?? null)
    if (old) this.disposeDeck(old)
    this.current = null
    if (this.transition) this.disposeDeck(this.transition.incoming)
    this.transition = null
    this.forcedMixAt = null
    const deck = next ? await this.createDeck(next) : null
    if (!deck || this.timer === null) {
      if (deck) this.disposeDeck(deck)
      this.stop()
      this.onEmpty?.()
      return
    }
    deck.fader.gain.value = 1
    deck.el.playbackRate = clampRate(this.options.rate)
    await deck.el.play().catch(() => undefined)
    this.setCurrent(deck)
  }

  private async prepareNext(out: Deck, mixAt: number): Promise<void> {
    this.preparing = true
    const next = this.pick(out.track)
    const deck = next ? await this.createDeck(next) : null
    this.preparing = false
    if (!deck) {
      this.prepareFailedFor = out
      return
    }
    if (this.current !== out || this.timer === null) {
      this.disposeDeck(deck)
      return
    }
    const cueAt = planCueTime(deck.track.analysis)
    this.transition = {
      incoming: deck,
      mixAt,
      cueAt,
      matched: canBeatMatch(out.track.analysis, deck.track.analysis),
      started: false,
      fadeStartedAt: null,
      fadeEndsAt: null,
      errEma: 0,
    }
  }

  private tick(): void {
    const out = this.current
    const ctx = this.ctx
    if (!out || !ctx) return
    const outTime = out.el.currentTime
    const t = this.transition

    if (!t) {
      const mixAt = this.mixPoint(out)
      if (
        !this.preparing &&
        this.prepareFailedFor !== out &&
        outTime >= mixAt - PRELOAD_SEC * out.el.playbackRate
      ) {
        void this.prepareNext(out, mixAt)
      }
      this.glideToRate(out)
      return
    }

    const outA = out.track.analysis
    const inc = t.incoming
    const inA = inc.track.analysis
    const outRate = out.el.playbackRate
    const matchedRate = t.matched ? clampRate((outRate * outA.bpm) / inA.bpm) : clampRate(this.options.rate)
    const leadSec = t.matched ? LEAD_BEATS * beatDuration(outA) : 0

    if (!t.started && outTime >= t.mixAt - leadSec) {
      t.started = true
      const startAt = t.matched ? Math.max(0, t.cueAt - LEAD_BEATS * beatDuration(inA)) : t.cueAt
      inc.el.currentTime = startAt
      inc.el.playbackRate = matchedRate
      void inc.el.play().catch(() => undefined)
    }
    if (!t.started) return

    if (t.matched) this.lockPhase(t, outTime, matchedRate)

    if (t.fadeStartedAt === null && outTime >= t.mixAt) {
      const fadeBeats = t.matched ? BEATS_PER_PHRASE : BEATS_PER_PHRASE / 2
      const fadeSec = Math.max(2, Math.min(
        (fadeBeats * beatDuration(outA)) / outRate,
        Math.max(2, (outA.durationSec - outTime) / outRate - 0.5),
      ))
      const now = ctx.currentTime
      out.fader.gain.cancelScheduledValues(now)
      inc.fader.gain.cancelScheduledValues(now)
      out.fader.gain.setValueCurveAtTime(equalPowerCurve(false), now, fadeSec)
      inc.fader.gain.setValueCurveAtTime(equalPowerCurve(true), now, fadeSec)
      t.fadeStartedAt = now
      t.fadeEndsAt = now + fadeSec
    }

    if (t.fadeEndsAt !== null && ctx.currentTime >= t.fadeEndsAt) this.finishTransition()
  }

  private finishTransition(): void {
    const out = this.current
    const t = this.transition
    if (!out || !t || !this.ctx) return
    this.transition = null
    this.forcedMixAt = null
    out.el.onended = null
    this.disposeDeck(out)
    t.incoming.fader.gain.cancelScheduledValues(this.ctx.currentTime)
    t.incoming.fader.gain.value = 1
    this.setCurrent(t.incoming)
  }

  /** Keep the incoming deck on the outgoing deck's beat (a tiny DJ pitch-bend loop). */
  private lockPhase(t: Transition, outTime: number, matchedRate: number): void {
    const out = this.current
    if (!out) return
    const outA = out.track.analysis
    const inc = t.incoming
    const inA = inc.track.analysis
    // Where the incoming track should be right now, in its own beats.
    const targetBeats = (outTime - t.mixAt) / beatDuration(outA)
    const actualBeats = (inc.el.currentTime - t.cueAt) / beatDuration(inA)
    const errBeats = actualBeats - targetBeats
    if (Math.abs(errBeats) > LOCK_JUMP_BEATS) {
      if (t.fadeStartedAt === null || Math.abs(errBeats) > 1) {
        inc.el.currentTime = Math.max(0, t.cueAt + targetBeats * beatDuration(inA))
        t.errEma = 0
      }
      return
    }
    t.errEma = t.errEma * 0.75 + errBeats * 0.25
    const errSec = t.errEma * beatDuration(inA)
    const nudge = Math.abs(errSec) < LOCK_DEADBAND_SEC ? 0 : Math.max(-MAX_NUDGE, Math.min(MAX_NUDGE, errSec))
    const rate = clampRate(matchedRate - nudge)
    if (Math.abs(inc.el.playbackRate - rate) > 0.001) inc.el.playbackRate = rate
  }

  /** After a blend, drift the new track to the dancer's chosen speed. */
  private glideToRate(deck: Deck): void {
    const target = clampRate(this.options.rate)
    const currentRate = deck.el.playbackRate
    const diff = target - currentRate
    if (Math.abs(diff) < 0.0005) return
    const step = (GLIDE_PER_SEC * TICK_MS) / 1000
    deck.el.playbackRate = Math.abs(diff) <= step ? target : currentRate + Math.sign(diff) * step
  }
}

export const musicPlayer = new MusicPlayer()

if (import.meta.env.DEV && typeof window !== 'undefined') {
  ;(window as unknown as { __passoMusic?: MusicPlayer }).__passoMusic = musicPlayer
}
