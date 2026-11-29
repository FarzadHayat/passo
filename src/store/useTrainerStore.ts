import { create } from 'zustand'
import { grooveEngine } from '../audio/GrooveEngine'
import { mediaSessionBridge } from '../audio/mediaSession'
import { TapTempoTracker } from '../audio/tapTempo'
import { musicPlayer, type NowPlaying } from '../library/MusicPlayer'
import { MAX_RATE, MIN_RATE } from '../library/mixPlan'
import { ANY_FILTER, type MusicFilter } from '../library/musicFilter'
import { useLibraryStore } from '../library/useLibraryStore'
import { DEFAULT_STYLE_ID, getStyleById, getStylesByFamily } from '../styles/registry'
import type {
  DanceStyleDefinition,
  LayerMixState,
  PhraseFrequency,
  TempoRampConfig,
  TrainerSettings,
} from '../types/music'

const STORAGE_KEY = 'passo:v1'
const VALID_FREQUENCIES: readonly PhraseFrequency[] = ['off', '16', '32', 'surprise']

export type ThemeMode = 'dark' | 'light'
/** Synth groove, or the dancer's own tracks. */
export type SoundSource = 'groove' | 'music'

interface PersistedState {
  settings: TrainerSettings
  theme: ThemeMode
  source: SoundSource
  musicRate: number
  musicFilter: MusicFilter
}

export interface TrainerStore extends TrainerSettings {
  isPlaying: boolean
  theme: ThemeMode
  announcement: string
  source: SoundSource
  /** Speed multiplier for My Music (1 = original tempo). */
  musicRate: number
  /** Which of the dancer's songs play: crate, tempo and energy. */
  musicFilter: MusicFilter
  nowPlaying: NowPlaying | null
  setMusicFilter: (patch: Partial<MusicFilter>) => void

  setSource: (source: SoundSource) => void
  setMusicRate: (rate: number) => void
  skipTrack: () => void

  selectStyle: (styleId: string) => void
  stepStyle: (delta: -1 | 1) => void
  setBpm: (bpm: number) => void
  nudgeBpm: (delta: number) => void
  setPhraseFrequency: (f: PhraseFrequency) => void
  setTempoRamp: (patch: Partial<TempoRampConfig>) => void
  togglePlay: () => Promise<void>
  tapTempo: () => void
  toggleTheme: () => void
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function createDefaultMix(): LayerMixState {
  return {
    boom: { level: 0.92, muted: false },
    chick: { level: 0.86, muted: false },
    bass: { level: 0.82, muted: false },
    vibe: { level: 0.66, muted: false },
    cue: { level: 0.78, muted: false },
  }
}

function defaultRampMaxBpm(style: DanceStyleDefinition): number {
  return clamp(style.tempo.sweetSpot[1] + 6, style.tempo.defaultBpm + 4, style.tempo.maxBpm)
}

function buildStyleDefaults(style: DanceStyleDefinition): TrainerSettings {
  return {
    styleId: style.id,
    bpm: style.tempo.defaultBpm,
    showDoubleTime: false,
    energy: style.defaults.energy,
    bounce: style.defaults.bounce,
    phraseFrequency: style.defaults.phraseFrequency,
    breakStyle: style.defaults.breakStyle,
    countingModeId: style.defaults.countingModeId,
    cueMode: 'off',
    mix: createDefaultMix(),
    tempoRamp: {
      enabled: false,
      stepBpm: 2,
      everyPhrases: 1,
      maxBpm: defaultRampMaxBpm(style),
    },
    masterVolume: 0.88,
  }
}

export function extractTrainerSettings(state: TrainerSettings): TrainerSettings {
  return {
    styleId: state.styleId,
    bpm: state.bpm,
    showDoubleTime: state.showDoubleTime,
    energy: state.energy,
    bounce: state.bounce,
    phraseFrequency: state.phraseFrequency,
    breakStyle: state.breakStyle,
    countingModeId: state.countingModeId,
    cueMode: state.cueMode,
    mix: state.mix,
    tempoRamp: state.tempoRamp,
    masterVolume: state.masterVolume,
  }
}

/** Rates move in whole percent steps within the clean time-stretch band. */
function roundRate(rate: number): number {
  return Math.round(clamp(rate, MIN_RATE, MAX_RATE) * 100) / 100
}

const TEMPO_FILTERS: readonly string[] = ['any', 'slow', 'medium', 'fast']
const ENERGY_FILTERS: readonly string[] = ['any', 'chill', 'groove', 'hype']

function parseMusicFilter(value: unknown): MusicFilter {
  if (!isRecord(value)) return ANY_FILTER
  return {
    crate: typeof value.crate === 'string' ? value.crate : null,
    tempo: TEMPO_FILTERS.includes(String(value.tempo)) ? (value.tempo as MusicFilter['tempo']) : 'any',
    energy: ENERGY_FILTERS.includes(String(value.energy))
      ? (value.energy as MusicFilter['energy'])
      : 'any',
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function loadInitialState(): PersistedState {
  const fallbackStyle = getStyleById(DEFAULT_STYLE_ID)
  const fallback: PersistedState = {
    settings: buildStyleDefaults(fallbackStyle),
    theme: 'dark',
    source: 'groove',
    musicRate: 1,
    musicFilter: ANY_FILTER,
  }

  if (typeof window === 'undefined') return fallback

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) return fallback

    const rawSettings = isRecord(parsed.settings) ? parsed.settings : parsed
    const requestedStyleId =
      typeof rawSettings.styleId === 'string' ? rawSettings.styleId : DEFAULT_STYLE_ID
    const style = getStyleById(requestedStyleId)
    const defaults = buildStyleDefaults(style)

    const bpm =
      typeof rawSettings.bpm === 'number' && Number.isFinite(rawSettings.bpm)
        ? Math.round(clamp(rawSettings.bpm, style.tempo.minBpm, style.tempo.maxBpm))
        : defaults.bpm

    const phraseFrequency =
      typeof rawSettings.phraseFrequency === 'string' &&
      (VALID_FREQUENCIES as readonly string[]).includes(rawSettings.phraseFrequency)
        ? (rawSettings.phraseFrequency as PhraseFrequency)
        : defaults.phraseFrequency

    const rawRamp = isRecord(rawSettings.tempoRamp) ? rawSettings.tempoRamp : null
    const tempoRamp: TempoRampConfig = {
      enabled: typeof rawRamp?.enabled === 'boolean' ? rawRamp.enabled : defaults.tempoRamp.enabled,
      stepBpm:
        typeof rawRamp?.stepBpm === 'number' && Number.isFinite(rawRamp.stepBpm)
          ? Math.round(clamp(rawRamp.stepBpm, 1, 6))
          : defaults.tempoRamp.stepBpm,
      everyPhrases:
        typeof rawRamp?.everyPhrases === 'number' && Number.isFinite(rawRamp.everyPhrases)
          ? Math.round(clamp(rawRamp.everyPhrases, 1, 4))
          : defaults.tempoRamp.everyPhrases,
      maxBpm:
        typeof rawRamp?.maxBpm === 'number' && Number.isFinite(rawRamp.maxBpm)
          ? Math.round(clamp(rawRamp.maxBpm, style.tempo.minBpm, style.tempo.maxBpm))
          : defaults.tempoRamp.maxBpm,
    }

    const theme: ThemeMode = parsed.theme === 'light' ? 'light' : 'dark'
    const source: SoundSource = parsed.source === 'music' ? 'music' : 'groove'
    const musicRate =
      typeof parsed.musicRate === 'number' && Number.isFinite(parsed.musicRate)
        ? roundRate(parsed.musicRate)
        : 1
    const musicFilter = parseMusicFilter(parsed.musicFilter)

    return {
      settings: {
        ...defaults,
        bpm,
        phraseFrequency,
        tempoRamp,
      },
      theme,
      source,
      musicRate,
      musicFilter,
    }
  } catch {
    return fallback
  }
}

function persistState(state: TrainerStore): void {
  if (typeof window === 'undefined') return
  try {
    const payload: PersistedState = {
      settings: extractTrainerSettings(state),
      theme: state.theme,
      source: state.source,
      musicRate: state.musicRate,
      musicFilter: state.musicFilter,
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // Storage may be unavailable in private browsing or restricted contexts.
  }
}

function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.theme = theme
  const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (themeColor) {
    themeColor.content = theme === 'light' ? '#F3F4F6' : '#121116'
  }
}

let wakeLockSentinel: WakeLockSentinel | null = null

async function acquireWakeLock(): Promise<void> {
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator) || !navigator.wakeLock) return
  if (wakeLockSentinel && !wakeLockSentinel.released) return
  try {
    wakeLockSentinel = await navigator.wakeLock.request('screen')
    wakeLockSentinel.addEventListener('release', () => {
      wakeLockSentinel = null
    })
  } catch {
    // Ignore unsupported platforms, battery saver rejections, or background tabs.
  }
}

async function releaseWakeLock(): Promise<void> {
  if (!wakeLockSentinel) return
  try {
    await wakeLockSentinel.release()
  } catch {
    // Already released.
  } finally {
    wakeLockSentinel = null
  }
}

const tapTracker = new TapTempoTracker()
const initial = loadInitialState()
applyThemeToDocument(initial.theme)

export const useTrainerStore = create<TrainerStore>((set, get) => {
  const buildMediaMeta = (state: TrainerStore) => {
    const style = getStyleById(state.styleId)
    if (state.source === 'music' && state.nowPlaying) {
      return {
        title: state.nowPlaying.title,
        artist: state.nowPlaying.artist || style.name,
        album: 'Passo',
      }
    }
    return {
      title: style.name,
      artist: `${state.bpm} BPM`,
      album: 'Passo',
    }
  }

  const commitSettings = (
    updater: (state: TrainerStore) => Partial<TrainerStore>,
    syncAudio = true,
  ) => {
    set((state) => ({ ...state, ...updater(state) }))
    const next = get()
    if (syncAudio) {
      grooveEngine.updateSettings(extractTrainerSettings(next))
      if (next.isPlaying) {
        mediaSessionBridge.updateMetadata(buildMediaMeta(next))
      }
    }
    persistState(next)
  }

  return {
    ...initial.settings,
    isPlaying: false,
    theme: initial.theme,
    announcement: '',
    source: initial.source,
    musicRate: initial.musicRate,
    musicFilter: initial.musicFilter,
    nowPlaying: null,

    setMusicFilter: (patch) => {
      const musicFilter = { ...get().musicFilter, ...patch }
      musicPlayer.update({ filter: musicFilter })
      commitSettings(() => ({ musicFilter }), false)
    },

    setSource: (source) => {
      const state = get()
      if (state.source === source) return
      if (state.isPlaying) void state.togglePlay()
      commitSettings(
        () => ({ source, announcement: source === 'music' ? 'My Music' : 'Groove' }),
        false,
      )
    },

    setMusicRate: (rate) => {
      const next = roundRate(rate)
      if (next === get().musicRate) return
      musicPlayer.update({ rate: next })
      const pct = Math.round((next - 1) * 100)
      commitSettings(
        () => ({ musicRate: next, announcement: `Tempo ${pct > 0 ? '+' : ''}${pct}%` }),
        false,
      )
    },

    skipTrack: () => {
      if (get().source !== 'music' || !get().isPlaying) return
      musicPlayer.skip()
      set({ announcement: 'Next track on the next phrase' })
    },

    selectStyle: (styleId) => {
      const style = getStyleById(styleId)
      commitSettings((state) => ({
        styleId: style.id,
        bpm: style.tempo.defaultBpm,
        energy: style.defaults.energy,
        bounce: style.defaults.bounce,
        countingModeId: style.defaults.countingModeId,
        phraseFrequency: style.defaults.phraseFrequency,
        breakStyle: style.defaults.breakStyle,
        tempoRamp: {
          ...state.tempoRamp,
          maxBpm: defaultRampMaxBpm(style),
        },
        announcement:
          state.source === 'music' ? style.name : `${style.name}, ${style.tempo.defaultBpm} BPM`,
      }))
      if (get().source === 'music') {
        musicPlayer.update({ styleId: style.id, countingModeId: style.defaults.countingModeId })
      }
    },

    stepStyle: (delta) => {
      const current = getStyleById(get().styleId)
      const familyStyles = getStylesByFamily(current.family)
      if (familyStyles.length <= 1) return
      const idx = familyStyles.findIndex((s) => s.id === current.id)
      const nextIdx = (idx + delta + familyStyles.length) % familyStyles.length
      const next = familyStyles[nextIdx]
      if (next) {
        get().selectStyle(next.id)
      }
    },

    setBpm: (bpm) => {
      const style = getStyleById(get().styleId)
      const clamped = Math.round(clamp(bpm, style.tempo.minBpm, style.tempo.maxBpm))
      if (clamped === get().bpm) return
      commitSettings((state) => ({
        bpm: clamped,
        tempoRamp:
          state.tempoRamp.maxBpm < clamped
            ? { ...state.tempoRamp, maxBpm: clamped }
            : state.tempoRamp,
      }))
    },

    nudgeBpm: (delta) => {
      const state = get()
      if (state.source === 'music') {
        state.setMusicRate(state.musicRate + delta / 100)
        return
      }
      const style = getStyleById(state.styleId)
      const nextBpm = Math.round(clamp(state.bpm + delta, style.tempo.minBpm, style.tempo.maxBpm))
      if (nextBpm === state.bpm) return
      commitSettings((prev) => ({
        bpm: nextBpm,
        tempoRamp:
          prev.tempoRamp.maxBpm < nextBpm
            ? { ...prev.tempoRamp, maxBpm: nextBpm }
            : prev.tempoRamp,
        announcement: `${nextBpm} BPM`,
      }))
    },

    setPhraseFrequency: (f) => {
      commitSettings(() => ({
        phraseFrequency: f,
        announcement: f === 'off' ? 'Phrase events off' : `Phrase events every ${f}`,
      }))
    },

    setTempoRamp: (patch) => {
      const state = get()
      const style = getStyleById(state.styleId)
      const merged: TempoRampConfig = {
        ...state.tempoRamp,
        ...patch,
      }
      merged.stepBpm = Math.round(clamp(merged.stepBpm, 1, 6))
      merged.everyPhrases = Math.round(clamp(merged.everyPhrases, 1, 4))
      merged.maxBpm = Math.round(clamp(merged.maxBpm, state.bpm, style.tempo.maxBpm))

      commitSettings(() => ({
        tempoRamp: merged,
        announcement:
          patch.enabled !== undefined
            ? `Tempo ramp ${merged.enabled ? 'on' : 'off'}`
            : state.announcement,
      }))
    },

    togglePlay: async () => {
      const state = get()
      if (state.source === 'music') {
        if (state.isPlaying) {
          musicPlayer.pause()
          mediaSessionBridge.deactivate(buildMediaMeta(state))
          void releaseWakeLock()
          set({ isPlaying: false, announcement: 'Paused' })
          return
        }
        if (musicPlayer.isPaused) {
          set({ isPlaying: true })
          const resumed = await musicPlayer.resume().catch(() => false)
          if (resumed) {
            mediaSessionBridge.activate(buildMediaMeta(get()))
            void acquireWakeLock()
            set({ announcement: 'Playing' })
            return
          }
          musicPlayer.stop()
        }
        set({ isPlaying: true })
        let started = false
        try {
          started = await musicPlayer.start({
            filter: state.musicFilter,
            styleId: state.styleId,
            countingModeId: state.countingModeId,
            rate: state.musicRate,
            volume: state.masterVolume,
          })
        } catch {
          started = false
        }
        if (!started) {
          musicPlayer.stop()
          set({ isPlaying: false, announcement: 'No songs match' })
          return
        }
        mediaSessionBridge.activate(buildMediaMeta(get()))
        void acquireWakeLock()
        set({ announcement: 'Playing My Music' })
        return
      }
      if (state.isPlaying) {
        grooveEngine.stop()
        mediaSessionBridge.deactivate(buildMediaMeta(state))
        void releaseWakeLock()
        set({ isPlaying: false, announcement: 'Stopped' })
        return
      }

      const settings = extractTrainerSettings(state)
      const style = getStyleById(state.styleId)
      try {
        grooveEngine.start(settings)
        mediaSessionBridge.activate(buildMediaMeta(state))
        void acquireWakeLock()
        set({
          isPlaying: true,
          announcement: `Playing ${style.name} at ${state.bpm} BPM`,
        })
      } catch {
        set({ isPlaying: false, announcement: 'Audio playback blocked' })
      }
    },

    tapTempo: () => {
      if (get().source === 'music') return
      const tapped = tapTracker.tap()
      if (tapped === null) return
      const state = get()
      const style = getStyleById(state.styleId)
      const mult = style.tempo.doubleTimeMultiplier
      let resolved = tapped
      if (
        (state.showDoubleTime || tapped > style.tempo.maxBpm) &&
        tapped / mult >= style.tempo.minBpm &&
        tapped / mult <= style.tempo.maxBpm
      ) {
        resolved = tapped / mult
      }
      const nextBpm = Math.round(clamp(resolved, style.tempo.minBpm, style.tempo.maxBpm))
      commitSettings((prev) => ({
        bpm: nextBpm,
        tempoRamp:
          prev.tempoRamp.maxBpm < nextBpm
            ? { ...prev.tempoRamp, maxBpm: nextBpm }
            : prev.tempoRamp,
        announcement: `Tempo ${nextBpm} BPM`,
      }))
    },

    toggleTheme: () => {
      const nextTheme: ThemeMode = get().theme === 'dark' ? 'light' : 'dark'
      applyThemeToDocument(nextTheme)
      commitSettings(
        () => ({
          theme: nextTheme,
          announcement: `${nextTheme === 'light' ? 'Light' : 'Dark'} theme`,
        }),
        false,
      )
    },
  }
})

grooveEngine.setOnBpmRamp((rampedBpm) => {
  const state = useTrainerStore.getState()
  const style = getStyleById(state.styleId)
  const clamped = Math.round(clamp(rampedBpm, style.tempo.minBpm, style.tempo.maxBpm))
  if (clamped === state.bpm) return
  useTrainerStore.setState({
    bpm: clamped,
    announcement: `Tempo ramped to ${clamped} BPM`,
  })
  if (state.isPlaying) {
    mediaSessionBridge.updateMetadata({
      title: style.name,
      artist: `${clamped} BPM`,
      album: 'Passo',
    })
  }
  persistState(useTrainerStore.getState())
})

mediaSessionBridge.setHandlers({
  onPlay: () => {
    if (!useTrainerStore.getState().isPlaying) {
      void useTrainerStore.getState().togglePlay()
    }
  },
  onPause: () => {
    if (useTrainerStore.getState().isPlaying) {
      void useTrainerStore.getState().togglePlay()
    }
  },
  onPreviousTrack: () => {
    useTrainerStore.getState().stepStyle(-1)
  },
  onNextTrack: () => {
    const state = useTrainerStore.getState()
    if (state.source === 'music') state.skipTrack()
    else state.stepStyle(1)
  },
})

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && useTrainerStore.getState().isPlaying) {
      void acquireWakeLock()
    }
  })
}

musicPlayer.setTrackSource(() => useLibraryStore.getState().tracks)
musicPlayer.setListeners({
  onTrackChange: (nowPlaying) => {
    useTrainerStore.setState({
      nowPlaying,
      announcement: nowPlaying ? `Now playing ${nowPlaying.title}` : useTrainerStore.getState().announcement,
    })
    const state = useTrainerStore.getState()
    if (nowPlaying && state.isPlaying && state.source === 'music') {
      mediaSessionBridge.updateMetadata({
        title: nowPlaying.title,
        artist: nowPlaying.artist || getStyleById(state.styleId).name,
        album: 'Passo',
      })
    }
  },
  onEmpty: () => {
    useTrainerStore.setState({ isPlaying: false, announcement: 'No more songs match' })
    void releaseWakeLock()
  },
})
