import { create } from 'zustand'
import { grooveEngine } from '../audio/GrooveEngine'
import { mediaSessionBridge } from '../audio/mediaSession'
import { TapTempoTracker } from '../audio/tapTempo'
import { DEFAULT_STYLE_ID, getStyleById, getStylesByFamily } from '../styles/registry'
import type {
  BreakStyle,
  CueMode,
  DanceStyleDefinition,
  LayerId,
  LayerMixState,
  ManualTriggerKind,
  PhraseFrequency,
  TempoRampConfig,
  TrainerSettings,
} from '../types/music'

const STORAGE_KEY = 'passo:v1'
const LAYER_IDS: readonly LayerId[] = ['boom', 'chick', 'bass', 'vibe', 'cue']
const VALID_FREQUENCIES: readonly PhraseFrequency[] = ['off', '16', '32', 'surprise']
const VALID_BREAK_STYLES: readonly BreakStyle[] = [
  'hard-drop',
  'hesitation',
  'breath',
  'hit-and-hold',
  'half-time',
  'random',
]
const VALID_CUE_MODES: readonly CueMode[] = ['off', 'downbeat', 'full']

export type ThemeMode = 'dark' | 'light'
export type ViewMode = 'simple' | 'studio'

interface PersistedState {
  settings: TrainerSettings
  theme: ThemeMode
  viewMode: ViewMode
  showStepGrid: boolean
}

export interface TrainerStore extends TrainerSettings {
  isPlaying: boolean
  theme: ThemeMode
  viewMode: ViewMode
  showStepGrid: boolean
  announcement: string

  selectStyle: (styleId: string) => void
  stepStyle: (delta: -1 | 1) => void
  setBpm: (bpm: number) => void
  nudgeBpm: (delta: number) => void
  setEnergy: (v: number) => void
  setBounce: (v: number) => void
  setPhraseFrequency: (f: PhraseFrequency) => void
  setBreakStyle: (s: BreakStyle) => void
  setCountingMode: (id: string) => void
  setCueMode: (mode: CueMode) => void
  setLayerLevel: (layer: LayerId, level: number) => void
  toggleLayerMute: (layer: LayerId) => void
  setTempoRamp: (patch: Partial<TempoRampConfig>) => void
  togglePlay: () => Promise<void>
  triggerManual: (kind: ManualTriggerKind) => void
  tapTempo: () => void
  toggleTheme: () => void
  setViewMode: (mode: ViewMode) => void
  toggleStepGrid: () => void
  resetStyleDefaults: () => void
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
    cueMode: 'downbeat',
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function sanitizeMix(raw: unknown): LayerMixState {
  const defaults = createDefaultMix()
  if (!isRecord(raw)) return defaults
  const next: LayerMixState = { ...defaults }
  for (const id of LAYER_IDS) {
    const item = raw[id]
    if (isRecord(item)) {
      const level =
        typeof item.level === 'number' && Number.isFinite(item.level)
          ? clamp(item.level, 0, 1)
          : defaults[id].level
      const muted =
        id === 'cue'
          ? false
          : typeof item.muted === 'boolean'
            ? item.muted
            : defaults[id].muted
      next[id] = { level, muted }
    }
  }
  return next
}

function loadInitialState(): PersistedState {
  const fallbackStyle = getStyleById(DEFAULT_STYLE_ID)
  const fallback: PersistedState = {
    settings: buildStyleDefaults(fallbackStyle),
    theme: 'dark',
    viewMode: 'simple',
    showStepGrid: false,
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

    const energy =
      typeof rawSettings.energy === 'number' && Number.isFinite(rawSettings.energy)
        ? clamp(rawSettings.energy, 0, 1)
        : defaults.energy

    const bounce =
      typeof rawSettings.bounce === 'number' && Number.isFinite(rawSettings.bounce)
        ? clamp(rawSettings.bounce, 0, 1)
        : defaults.bounce

    const phraseFrequency =
      typeof rawSettings.phraseFrequency === 'string' &&
      (VALID_FREQUENCIES as readonly string[]).includes(rawSettings.phraseFrequency)
        ? (rawSettings.phraseFrequency as PhraseFrequency)
        : defaults.phraseFrequency

    const breakStyle =
      typeof rawSettings.breakStyle === 'string' &&
      (VALID_BREAK_STYLES as readonly string[]).includes(rawSettings.breakStyle)
        ? (rawSettings.breakStyle as BreakStyle)
        : defaults.breakStyle

    const countingModeId =
      typeof rawSettings.countingModeId === 'string' &&
      style.countingModes.some((mode) => mode.id === rawSettings.countingModeId)
        ? rawSettings.countingModeId
        : defaults.countingModeId

    const cueMode =
      typeof rawSettings.cueMode === 'string' &&
      (VALID_CUE_MODES as readonly string[]).includes(rawSettings.cueMode)
        ? (rawSettings.cueMode as CueMode)
        : defaults.cueMode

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
    const viewMode: ViewMode = parsed.viewMode === 'studio' ? 'studio' : 'simple'
    const showStepGrid = typeof parsed.showStepGrid === 'boolean' ? parsed.showStepGrid : false

    return {
      settings: {
        styleId: style.id,
        bpm,
        showDoubleTime: false,
        energy,
        bounce,
        phraseFrequency,
        breakStyle,
        countingModeId,
        cueMode,
        mix: sanitizeMix(rawSettings.mix),
        tempoRamp,
        masterVolume: defaults.masterVolume,
      },
      theme,
      viewMode,
      showStepGrid,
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
      viewMode: state.viewMode,
      showStepGrid: state.showStepGrid,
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

const MANUAL_LABELS: Record<ManualTriggerKind, string> = {
  break: 'Break',
  drop: 'Drop',
  'half-time': 'Half-time',
}

export const useTrainerStore = create<TrainerStore>((set, get) => {
  const buildMediaMeta = (state: TrainerStore) => {
    const style = getStyleById(state.styleId)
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
    viewMode: initial.viewMode,
    showStepGrid: initial.showStepGrid,
    announcement: '',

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
        announcement: `${style.name}, ${style.tempo.defaultBpm} BPM`,
      }))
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

    setEnergy: (v) => {
      const clamped = clamp(v, 0, 1)
      commitSettings(() => ({ energy: clamped }))
    },

    setBounce: (v) => {
      const clamped = clamp(v, 0, 1)
      commitSettings(() => ({ bounce: clamped }))
    },

    setPhraseFrequency: (f) => {
      commitSettings(() => ({
        phraseFrequency: f,
        announcement: f === 'off' ? 'Phrase events off' : `Phrase events every ${f}`,
      }))
    },

    setBreakStyle: (s) => {
      commitSettings(() => ({
        breakStyle: s,
        announcement: `Break style ${s.replaceAll('-', ' ')}`,
      }))
    },

    setCountingMode: (id) => {
      const style = getStyleById(get().styleId)
      const mode = style.countingModes.find((item) => item.id === id)
      if (!mode) return
      commitSettings(() => ({
        countingModeId: mode.id,
        announcement: `Count display ${mode.label}`,
      }))
    },

    setCueMode: (mode) => {
      commitSettings(() => ({
        cueMode: mode,
        announcement: `Count cue ${mode}`,
      }))
    },

    setLayerLevel: (layer, level) => {
      const clamped = clamp(level, 0, 1)
      commitSettings((state) => ({
        mix: {
          ...state.mix,
          [layer]: {
            ...state.mix[layer],
            level: clamped,
          },
        },
      }))
    },

    toggleLayerMute: (layer) => {
      const nextMuted = !get().mix[layer].muted
      commitSettings((state) => ({
        mix: {
          ...state.mix,
          [layer]: {
            ...state.mix[layer],
            muted: nextMuted,
          },
        },
        announcement: `${layer} ${nextMuted ? 'muted' : 'unmuted'}`,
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

    triggerManual: (kind) => {
      const telemetry = grooveEngine.getTelemetry()
      if (telemetry.queuedTrigger === kind) {
        grooveEngine.clearManualTrigger()
        set({ announcement: `${MANUAL_LABELS[kind]} cancelled` })
        return
      }
      grooveEngine.triggerManual(kind)
      set({ announcement: `${MANUAL_LABELS[kind]} armed for next bar` })
    },

    tapTempo: () => {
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

    setViewMode: (mode) => {
      if (get().viewMode === mode) return
      commitSettings(
        () => ({
          viewMode: mode,
          announcement: mode === 'studio' ? 'Studio view' : 'Simple view',
        }),
        false,
      )
    },

    toggleStepGrid: () => {
      const next = !get().showStepGrid
      commitSettings(
        () => ({
          showStepGrid: next,
          announcement: next ? 'Pattern grid shown' : 'Pattern grid hidden',
        }),
        false,
      )
    },

    resetStyleDefaults: () => {
      const style = getStyleById(get().styleId)
      const defaults = buildStyleDefaults(style)
      tapTracker.reset()
      commitSettings(() => ({
        ...defaults,
        announcement: `Reset ${style.name} defaults`,
      }))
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
    useTrainerStore.getState().stepStyle(1)
  },
})

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && useTrainerStore.getState().isPlaying) {
      void acquireWakeLock()
    }
  })
}
