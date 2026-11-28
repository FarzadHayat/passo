import type { CueMode, ManualTriggerKind, PhraseFrequency } from '../types/music'

export interface HintEntry {
  title: string
  body: string
}

export const TRIGGER_HINTS: Record<ManualTriggerKind, HintEntry> = {
  break: {
    title: 'Break',
    body: 'Cuts the beat on the next bar so you can practice stopping, breathing, or holding a pose.',
  },
  drop: {
    title: 'Drop',
    body: 'Builds tension on the next bar, then slams the bass and full beat back in on count 1.',
  },
  'half-time': {
    title: 'Half-Time',
    body: 'Halves the feel on the next bar for slow body waves, isolations, and head movements.',
  },
}

export const STAGE_HINTS = {
  tap: {
    title: 'Tap tempo',
    body: 'Tap in rhythm to match the speed of any song or your own dance count.',
  },
  tempoRamp: {
    title: 'Tempo ramp',
    body: 'Gradually speeds up the tempo after each phrase until it reaches your target max BPM.',
  },
  reset: {
    title: 'Reset',
    body: 'Restores the active groove defaults for tempo, energy, cue, and layer levels.',
  },
  mute: {
    title: 'Mute (M)',
    body: 'Silences or restores this instrument layer.',
  },
} as const

export const FREQUENCY_HINTS: Record<PhraseFrequency, HintEntry> = {
  off: {
    title: 'Phrase events off',
    body: 'Keeps a steady looping groove with no automatic breaks or drops.',
  },
  '16': {
    title: 'Every 16 counts',
    body: 'Triggers a break or drop automatically every 16 dance counts (2 bars).',
  },
  '32': {
    title: 'Every 32 counts',
    body: 'Triggers a break or drop automatically every 32 dance counts (4 bars).',
  },
  surprise: {
    title: 'Surprise phrasing',
    body: 'Switches between 16 and 32 counts unpredictably so you train active listening.',
  },
}

export const CUE_HINTS: Record<CueMode, HintEntry> = {
  off: {
    title: 'Cue off',
    body: 'Turns off the woodblock count cue so you dance to the beat alone.',
  },
  downbeat: {
    title: 'Downbeat cue',
    body: 'Plays a crisp woodblock tick on count 1 to anchor each cycle.',
  },
  full: {
    title: 'Full cue',
    body: 'Plays woodblock ticks on count 1 and the chick syncopations.',
  },
}

export const GUIDE_SECTIONS: readonly { heading: string; items: readonly HintEntry[] }[] = [
  {
    heading: 'Live triggers',
    items: [
      TRIGGER_HINTS.break,
      TRIGGER_HINTS.drop,
      TRIGGER_HINTS['half-time'],
      STAGE_HINTS.tap,
    ],
  },
  {
    heading: 'Feel & settings',
    items: [
      {
        title: 'Energy',
        body: 'Adjusts drum density, percussion layers, and brightness from chill to peak club.',
      },
      STAGE_HINTS.tempoRamp,
      CUE_HINTS.downbeat,
      STAGE_HINTS.mute,
    ],
  },
]
