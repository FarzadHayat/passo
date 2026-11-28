import type { BreakStyle, CueMode, ManualTriggerKind, PhraseFrequency } from '../types/music'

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
  doubleTime: {
    title: 'Double-time (x2)',
    body: 'Switches the BPM readout between kick-pulse speed and DJ double-time without changing the beat.',
  },
  tap: {
    title: 'Tap tempo',
    body: 'Tap in rhythm to match the speed of any song or your own dance count.',
  },
  tempoRamp: {
    title: 'Tempo ramp',
    body: 'Gradually speeds up the tempo after each phrase until it reaches your target max BPM.',
  },
  patternGrid: {
    title: 'Groove pattern',
    body: 'Shows the live 16-step beat map so you can see where Boom and Chick land.',
  },
  reset: {
    title: 'Reset',
    body: 'Restores the active groove defaults for tempo, energy, bounce, breaks, and layer levels.',
  },
  mute: {
    title: 'Mute (M)',
    body: 'Silences or restores this instrument layer.',
  },
  solo: {
    title: 'Solo (S)',
    body: 'Plays only this layer so you can drill timing with one sound at a time.',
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

export const BREAK_STYLE_HINTS: Record<BreakStyle, HintEntry> = {
  'hard-drop': {
    title: 'Hard drop',
    body: 'Builds with a riser and fill, cuts briefly, then slams the bass back in on count 1.',
  },
  hesitation: {
    title: 'Hesitation',
    body: 'Drops the bass and drums for a quick beat right before count 1, then snaps back.',
  },
  breath: {
    title: 'Breath',
    body: 'Mutes drums and bass for 4 counts while the chords float, then returns on count 5.',
  },
  'hit-and-hold': {
    title: 'Hit & hold',
    body: 'Fires one sharp accent on count 1 followed by space to freeze or isolate.',
  },
  'half-time': {
    title: 'Half-time',
    body: 'Melts into a spacious half-speed groove for slow waves, then returns to normal time.',
  },
  random: {
    title: 'Random mix',
    body: 'Rotates through different break and drop styles automatically each phrase.',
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
      STAGE_HINTS.doubleTime,
      STAGE_HINTS.tap,
    ],
  },
  {
    heading: 'Break styles',
    items: [
      BREAK_STYLE_HINTS['hard-drop'],
      BREAK_STYLE_HINTS.hesitation,
      BREAK_STYLE_HINTS.breath,
      BREAK_STYLE_HINTS['hit-and-hold'],
      BREAK_STYLE_HINTS['half-time'],
      BREAK_STYLE_HINTS.random,
    ],
  },
  {
    heading: 'Feel & mix',
    items: [
      {
        title: 'Energy',
        body: 'Adjusts drum density, percussion layers, and brightness from chill to peak club.',
      },
      {
        title: 'Bounce',
        body: 'Shifts the feel from straight timing to an elastic Zouk and Lambada pocket.',
      },
      STAGE_HINTS.tempoRamp,
      CUE_HINTS.downbeat,
      STAGE_HINTS.mute,
      STAGE_HINTS.solo,
    ],
  },
]
