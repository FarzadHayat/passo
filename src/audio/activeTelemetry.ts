import { musicPlayer } from '../library/MusicPlayer'
import { useTrainerStore } from '../store/useTrainerStore'
import type { PlaybackTelemetry } from '../types/music'
import { grooveEngine } from './GrooveEngine'

export interface TelemetrySource {
  getTelemetry(): PlaybackTelemetry
}

/** Telemetry from whichever sound source is selected: the synth groove or My Music. */
export const activeTelemetry: TelemetrySource = {
  getTelemetry: () =>
    useTrainerStore.getState().source === 'music'
      ? musicPlayer.getTelemetry()
      : grooveEngine.getTelemetry(),
}
