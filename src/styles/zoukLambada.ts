import type {
  ChordBar,
  CountingMode,
  DanceStyleDefinition,
  PatternGrid,
  StepTrack,
} from '../types/music'

const STEPS_PER_BAR = 16

function steps(entries: Partial<Record<number, number>>): StepTrack {
  const track = Array.from<number>({ length: STEPS_PER_BAR }).fill(0)
  for (const [index, velocity] of Object.entries(entries)) {
    const step = Number(index)
    if (step >= 0 && step < STEPS_PER_BAR && typeof velocity === 'number') {
      track[step] = velocity
    }
  }
  return track
}

function bassNotes(entries: Partial<Record<number, number>>): readonly (number | null)[] {
  const track = Array.from<number | null>({ length: STEPS_PER_BAR }).fill(null)
  for (const [index, offset] of Object.entries(entries)) {
    const step = Number(index)
    if (step >= 0 && step < STEPS_PER_BAR && typeof offset === 'number') {
      track[step] = offset
    }
  }
  return track
}

export const ZOUK_LAMBADA_COUNTING_MODES: readonly CountingMode[] = [
  {
    id: 'boom-chick',
    label: 'Boom-Chick',
    stepLabels: {
      0: 'BOOM',
      3: 'chick',
      6: 'chick',
      8: 'BOOM',
      11: 'chick',
      14: 'chick',
    },
    accentSteps: [0, 8],
    chickSteps: [3, 6, 11, 14],
  },
  {
    id: 'zouk-1-2and',
    label: '1, 2&, 3, 4&',
    stepLabels: {
      0: '1',
      4: '2',
      6: '&',
      8: '3',
      12: '4',
      14: '&',
    },
    accentSteps: [0, 8],
    chickSteps: [4, 6, 12, 14],
  },
  {
    id: 'zouk-8',
    label: '1 (2) 3 4 / 5 (6) 7 8',
    stepLabels: {
      0: '1',
      2: '2',
      4: '3',
      6: '4',
      8: '5',
      10: '6',
      12: '7',
      14: '8',
    },
    accentSteps: [0, 8],
    chickSteps: [4, 6, 12, 14],
  },
  {
    id: 'lambada-123',
    label: 'Lambada 1-2-3',
    stepLabels: {
      0: '1',
      2: '2',
      4: '3',
      6: '4',
      8: '5',
      10: '6',
      12: '7',
      14: '8',
    },
    accentSteps: [0, 4, 8, 12],
    chickSteps: [2, 6, 10, 14],
  },
]

const CLUB_ZOUK_PROGRESSION: readonly ChordBar[] = [
  { bassRoot: 33, voicing: [57, 60, 64, 67, 71] }, // Am9
  { bassRoot: 29, voicing: [53, 57, 60, 64, 69] }, // Fmaj7
  { bassRoot: 38, voicing: [57, 60, 62, 64, 69] }, // Dm9
  { bassRoot: 40, voicing: [55, 59, 62, 64, 67] }, // Em7
]

const CLUB_ZOUK_BASE: PatternGrid = {
  kick: steps({ 0: 1.0, 4: 0.68, 6: 0.38, 8: 0.9, 12: 0.64, 14: 0.34 }),
  sub: steps({ 0: 0.76, 6: 0.42, 8: 0.72, 14: 0.36 }),
  rim: steps({ 3: 0.82, 6: 0.88, 11: 0.78, 14: 0.84 }),
  clap: steps({ 4: 0.8, 12: 0.82 }),
  hatClosed: steps({
    0: 0.56,
    2: 0.36,
    3: 0.58,
    4: 0.48,
    6: 0.62,
    8: 0.52,
    10: 0.34,
    11: 0.56,
    12: 0.46,
    14: 0.6,
  }),
  shaker: steps({
    0: 0.28,
    1: 0.16,
    2: 0.24,
    3: 0.3,
    4: 0.22,
    5: 0.15,
    6: 0.32,
    7: 0.18,
    8: 0.26,
    9: 0.16,
    10: 0.22,
    11: 0.28,
    12: 0.22,
    13: 0.15,
    14: 0.3,
    15: 0.2,
  }),
  bass: steps({ 0: 0.96, 6: 0.68, 8: 0.86, 12: 0.64 }),
  bassNotes: bassNotes({ 0: 0, 6: 0, 8: 0, 12: 7 }),
  chord: steps({ 0: 0.88, 8: 0.56 }),
}

const CLUB_ZOUK_LIFT: PatternGrid = {
  kick: steps({ 0: 1.0, 4: 0.72, 6: 0.44, 8: 0.94, 12: 0.68, 14: 0.42 }),
  sub: steps({ 0: 0.8, 6: 0.48, 8: 0.76, 14: 0.42 }),
  rim: steps({ 3: 0.86, 6: 0.92, 11: 0.84, 14: 0.9 }),
  clap: steps({ 4: 0.86, 12: 0.88 }),
  hatClosed: steps({
    0: 0.6,
    1: 0.28,
    2: 0.42,
    3: 0.64,
    4: 0.52,
    5: 0.3,
    6: 0.52,
    7: 0.34,
    8: 0.58,
    9: 0.28,
    10: 0.4,
    11: 0.62,
    12: 0.5,
    13: 0.32,
    14: 0.5,
    15: 0.44,
  }),
  hatOpen: steps({ 6: 0.56, 14: 0.62 }),
  shaker: steps({
    0: 0.32,
    1: 0.2,
    2: 0.28,
    3: 0.34,
    4: 0.26,
    5: 0.2,
    6: 0.36,
    7: 0.24,
    8: 0.3,
    9: 0.2,
    10: 0.26,
    11: 0.32,
    12: 0.26,
    13: 0.2,
    14: 0.36,
    15: 0.28,
  }),
  bass: steps({ 0: 0.98, 6: 0.74, 8: 0.9, 12: 0.68, 14: 0.52 }),
  bassNotes: bassNotes({ 0: 0, 6: 0, 8: 0, 12: 7, 14: 5 }),
  chord: steps({ 0: 0.92, 6: 0.42, 8: 0.64 }),
}

const CLUB_ZOUK_HALFTIME: PatternGrid = {
  kick: steps({ 0: 0.96, 6: 0.38 }),
  sub: steps({ 0: 0.84, 6: 0.34 }),
  rim: steps({ 3: 0.46, 6: 0.56, 11: 0.44, 14: 0.52 }),
  clap: steps({ 8: 0.78 }),
  hatClosed: steps({ 0: 0.42, 4: 0.34, 6: 0.46, 8: 0.4, 12: 0.32, 14: 0.44 }),
  shaker: steps({ 2: 0.2, 6: 0.26, 10: 0.2, 14: 0.24 }),
  bass: steps({ 0: 0.92, 8: 0.62 }),
  bassNotes: bassNotes({ 0: 0, 8: 0 }),
  chord: steps({ 0: 0.94 }),
}

const CABO_LAMBADA_PROGRESSION: readonly ChordBar[] = [
  { bassRoot: 36, voicing: [60, 63, 67, 70] }, // Cm7
  { bassRoot: 32, voicing: [56, 60, 63, 67] }, // Abmaj7
  { bassRoot: 39, voicing: [58, 63, 67, 70] }, // Eb
  { bassRoot: 31, voicing: [55, 59, 62, 65] }, // G7
]

const CABO_LAMBADA_BASE: PatternGrid = {
  kick: steps({ 0: 1.0, 4: 0.72, 6: 0.62, 8: 0.94, 12: 0.68, 14: 0.58 }),
  sub: steps({ 0: 0.46, 6: 0.34, 8: 0.42, 14: 0.3 }),
  rim: steps({ 3: 0.9, 6: 0.94, 11: 0.88, 14: 0.92 }),
  // Keep steps 4 and 12 clean in high percussion and clap so the 3-3-2 bounce pops
  hatClosed: steps({ 0: 0.74, 3: 0.78, 6: 0.86, 8: 0.72, 11: 0.76, 14: 0.84 }),
  guira: steps({ 0: 0.58, 3: 0.64, 6: 0.72, 8: 0.56, 11: 0.62, 14: 0.7 }),
  bass: steps({ 0: 0.96, 3: 0.76, 6: 0.84, 8: 0.9, 11: 0.74, 14: 0.82 }),
  bassNotes: bassNotes({ 0: 0, 3: 7, 6: 12, 8: 0, 11: 7, 14: 10 }),
  chord: steps({ 3: 0.64, 6: 0.78, 11: 0.62, 14: 0.76 }),
}

const CABO_LAMBADA_LIFT: PatternGrid = {
  kick: steps({ 0: 1.0, 4: 0.76, 6: 0.68, 8: 0.96, 12: 0.72, 14: 0.64 }),
  sub: steps({ 0: 0.5, 6: 0.4, 8: 0.46, 14: 0.36 }),
  rim: steps({ 3: 0.94, 6: 0.98, 11: 0.92, 14: 0.96 }),
  hatClosed: steps({ 0: 0.78, 3: 0.82, 6: 0.88, 8: 0.76, 11: 0.8, 14: 0.88 }),
  hatOpen: steps({ 6: 0.48, 14: 0.54 }),
  guira: steps({ 0: 0.64, 3: 0.7, 6: 0.78, 8: 0.62, 11: 0.68, 14: 0.76 }),
  shaker: steps({ 2: 0.28, 7: 0.3, 10: 0.26, 15: 0.34 }),
  bass: steps({ 0: 1.0, 3: 0.8, 6: 0.88, 8: 0.94, 11: 0.78, 14: 0.86 }),
  bassNotes: bassNotes({ 0: 0, 3: 7, 6: 12, 8: 0, 11: 7, 14: 12 }),
  chord: steps({ 3: 0.7, 6: 0.84, 11: 0.68, 14: 0.82 }),
}

const CABO_LAMBADA_HALFTIME: PatternGrid = {
  kick: steps({ 0: 0.94, 6: 0.52 }),
  sub: steps({ 0: 0.52 }),
  rim: steps({ 3: 0.58, 6: 0.64, 11: 0.52, 14: 0.6 }),
  hatClosed: steps({ 0: 0.56, 3: 0.5, 6: 0.6, 8: 0.52, 11: 0.48, 14: 0.58 }),
  bass: steps({ 0: 0.88, 6: 0.64, 8: 0.76 }),
  bassNotes: bassNotes({ 0: 0, 6: 7, 8: 0 }),
  chord: steps({ 0: 0.72, 6: 0.56 }),
}

const SOCIAL_ZOUK_PROGRESSION: readonly ChordBar[] = [
  { bassRoot: 31, voicing: [55, 58, 62, 65, 69] }, // Gm9
  { bassRoot: 39, voicing: [55, 58, 62, 63, 67] }, // Ebmaj7
  { bassRoot: 36, voicing: [55, 58, 60, 62, 63] }, // Cm9
  { bassRoot: 38, voicing: [53, 57, 60, 64] }, // Dm9
]

const SOCIAL_ZOUK_BASE: PatternGrid = {
  kick: steps({ 0: 1.0, 4: 0.7, 8: 0.92, 12: 0.66 }),
  sub: steps({ 0: 0.66, 8: 0.6 }),
  rim: steps({ 3: 0.78, 6: 0.86, 11: 0.76, 14: 0.84 }),
  clap: steps({ 4: 0.36, 12: 0.38 }),
  hatClosed: steps({ 0: 0.42, 3: 0.48, 6: 0.54, 8: 0.4, 11: 0.46, 14: 0.52 }),
  shaker: steps({ 2: 0.2, 6: 0.28, 10: 0.18, 14: 0.26 }),
  bass: steps({ 0: 0.92, 6: 0.66, 8: 0.84, 14: 0.6 }),
  bassNotes: bassNotes({ 0: 0, 6: 7, 8: 0, 14: 5 }),
  chord: steps({ 0: 0.82, 6: 0.46, 8: 0.68 }),
}

const SOCIAL_ZOUK_LIFT: PatternGrid = {
  kick: steps({ 0: 1.0, 4: 0.74, 6: 0.42, 8: 0.94, 12: 0.7, 14: 0.38 }),
  sub: steps({ 0: 0.7, 6: 0.36, 8: 0.66, 14: 0.32 }),
  rim: steps({ 3: 0.84, 6: 0.9, 11: 0.82, 14: 0.88 }),
  clap: steps({ 4: 0.46, 12: 0.48 }),
  hatClosed: steps({ 0: 0.48, 2: 0.3, 3: 0.52, 6: 0.58, 8: 0.46, 10: 0.28, 11: 0.5, 14: 0.56 }),
  hatOpen: steps({ 6: 0.4, 14: 0.44 }),
  shaker: steps({ 0: 0.24, 2: 0.24, 4: 0.2, 6: 0.32, 8: 0.22, 10: 0.22, 12: 0.2, 14: 0.3 }),
  bass: steps({ 0: 0.96, 6: 0.72, 8: 0.88, 14: 0.66 }),
  bassNotes: bassNotes({ 0: 0, 6: 7, 8: 0, 14: 5 }),
  chord: steps({ 0: 0.86, 6: 0.52, 8: 0.74 }),
}

const SOCIAL_ZOUK_HALFTIME: PatternGrid = {
  kick: steps({ 0: 0.92, 6: 0.34 }),
  sub: steps({ 0: 0.74 }),
  rim: steps({ 3: 0.42, 6: 0.56, 11: 0.4, 14: 0.54 }),
  clap: steps({ 8: 0.52 }),
  hatClosed: steps({ 0: 0.36, 6: 0.42, 8: 0.34, 14: 0.4 }),
  bass: steps({ 0: 0.88, 8: 0.64 }),
  bassNotes: bassNotes({ 0: 0, 8: 0 }),
  chord: steps({ 0: 0.88, 8: 0.62 }),
}

const LYRICAL_FLOW_PROGRESSION: readonly ChordBar[] = [
  { bassRoot: 41, voicing: [56, 60, 63, 67] }, // Fm9
  { bassRoot: 37, voicing: [53, 56, 60, 63] }, // Dbmaj9
  { bassRoot: 32, voicing: [56, 60, 63, 67] }, // Abmaj7
  { bassRoot: 39, voicing: [55, 58, 62, 65] }, // Ebadd9
]

const LYRICAL_FLOW_BASE: PatternGrid = {
  kick: steps({ 0: 0.96, 6: 0.44, 8: 0.76 }),
  sub: steps({ 0: 0.88, 8: 0.72 }),
  rim: steps({ 3: 0.52, 6: 0.62, 11: 0.5, 14: 0.58 }),
  clap: steps({ 8: 0.66 }),
  hatClosed: steps({ 0: 0.34, 6: 0.42, 8: 0.32, 14: 0.4 }),
  shaker: steps({ 3: 0.22, 6: 0.26, 11: 0.22, 14: 0.26 }),
  bass: steps({ 0: 0.92, 6: 0.52, 8: 0.78 }),
  bassNotes: bassNotes({ 0: 0, 6: 0, 8: 0 }),
  chord: steps({ 0: 0.95 }),
}

const LYRICAL_FLOW_LIFT: PatternGrid = {
  kick: steps({ 0: 0.98, 6: 0.48, 8: 0.82, 14: 0.36 }),
  sub: steps({ 0: 0.9, 6: 0.4, 8: 0.78 }),
  rim: steps({ 3: 0.6, 6: 0.68, 11: 0.58, 14: 0.66 }),
  clap: steps({ 4: 0.34, 8: 0.72, 12: 0.36 }),
  hatClosed: steps({ 0: 0.38, 3: 0.34, 6: 0.46, 8: 0.36, 11: 0.34, 14: 0.44 }),
  hatOpen: steps({ 6: 0.34, 14: 0.38 }),
  shaker: steps({ 2: 0.18, 3: 0.26, 6: 0.3, 10: 0.18, 11: 0.26, 14: 0.3 }),
  bass: steps({ 0: 0.95, 6: 0.58, 8: 0.82, 14: 0.46 }),
  bassNotes: bassNotes({ 0: 0, 6: 0, 8: 0, 14: 7 }),
  chord: steps({ 0: 0.96, 8: 0.52 }),
}

const LYRICAL_FLOW_HALFTIME: PatternGrid = {
  kick: steps({ 0: 0.9 }),
  sub: steps({ 0: 0.92 }),
  rim: steps({ 6: 0.46, 14: 0.48 }),
  clap: steps({ 8: 0.56 }),
  hatClosed: steps({ 0: 0.28, 8: 0.28 }),
  bass: steps({ 0: 0.9 }),
  bassNotes: bassNotes({ 0: 0 }),
  chord: steps({ 0: 0.96 }),
}

const URBAN_RNB_PROGRESSION: readonly ChordBar[] = [
  { bassRoot: 40, voicing: [59, 62, 66, 67, 71] }, // Em9
  { bassRoot: 36, voicing: [55, 59, 62, 64, 67] }, // Cmaj9
  { bassRoot: 33, voicing: [55, 59, 60, 64, 67] }, // Am9
  { bassRoot: 35, voicing: [57, 59, 62, 66] }, // Bm7
]

const URBAN_RNB_BASE: PatternGrid = {
  kick: steps({ 0: 1.0, 3: 0.66, 10: 0.82, 14: 0.56 }),
  sub: steps({ 0: 0.68, 10: 0.58 }),
  clap: steps({ 4: 0.86, 12: 0.88 }),
  snare: steps({ 4: 0.48, 12: 0.52 }),
  rim: steps({ 3: 0.54, 6: 0.64, 11: 0.52, 14: 0.62 }),
  hatClosed: steps({
    0: 0.52,
    2: 0.44,
    4: 0.56,
    6: 0.5,
    8: 0.5,
    10: 0.46,
    12: 0.54,
    14: 0.52,
    15: 0.36,
  }),
  bass: steps({ 0: 0.94, 3: 0.72, 6: 0.6, 10: 0.86, 14: 0.68 }),
  bassNotes: bassNotes({ 0: 0, 3: 0, 6: 7, 10: 5, 14: 7 }),
  chord: steps({ 0: 0.84, 6: 0.56, 10: 0.64 }),
}

const URBAN_RNB_LIFT: PatternGrid = {
  kick: steps({ 0: 1.0, 3: 0.72, 10: 0.88, 14: 0.62 }),
  sub: steps({ 0: 0.74, 10: 0.64 }),
  clap: steps({ 4: 0.9, 12: 0.92 }),
  snare: steps({ 4: 0.54, 7: 0.28, 12: 0.58, 15: 0.32 }),
  rim: steps({ 3: 0.6, 6: 0.7, 11: 0.58, 14: 0.68 }),
  hatClosed: steps({
    0: 0.58,
    2: 0.48,
    3: 0.36,
    4: 0.6,
    6: 0.54,
    7: 0.38,
    8: 0.56,
    10: 0.5,
    11: 0.36,
    12: 0.6,
    13: 0.34,
    14: 0.56,
    15: 0.44,
  }),
  hatOpen: steps({ 6: 0.46, 14: 0.54 }),
  bass: steps({ 0: 0.98, 3: 0.76, 6: 0.66, 10: 0.9, 14: 0.74 }),
  bassNotes: bassNotes({ 0: 0, 3: 0, 6: 7, 10: 5, 14: 7 }),
  chord: steps({ 0: 0.88, 6: 0.62, 10: 0.7, 14: 0.44 }),
}

const URBAN_RNB_HALFTIME: PatternGrid = {
  kick: steps({ 0: 0.94, 3: 0.48, 10: 0.62 }),
  sub: steps({ 0: 0.72, 10: 0.52 }),
  clap: steps({ 8: 0.84 }),
  snare: steps({ 8: 0.42 }),
  rim: steps({ 6: 0.48, 14: 0.52 }),
  hatClosed: steps({ 0: 0.44, 4: 0.38, 8: 0.44, 12: 0.38, 14: 0.42 }),
  bass: steps({ 0: 0.9, 10: 0.68 }),
  bassNotes: bassNotes({ 0: 0, 10: 5 }),
  chord: steps({ 0: 0.88, 10: 0.56 }),
}

const CLASSIC_LAMBADA_PROGRESSION: readonly ChordBar[] = [
  { bassRoot: 38, voicing: [62, 65, 69, 72] }, // Dm7
  { bassRoot: 34, voicing: [58, 62, 65, 69] }, // Bbmaj7
  { bassRoot: 36, voicing: [60, 64, 67, 72] }, // C
  { bassRoot: 33, voicing: [57, 61, 64, 67] }, // A7
]

const CLASSIC_LAMBADA_BASE: PatternGrid = {
  kick: steps({ 0: 1.0, 6: 0.68, 8: 0.94, 14: 0.66 }),
  sub: steps({ 0: 0.42, 8: 0.38 }),
  snare: steps({ 3: 0.62, 4: 0.74, 11: 0.6, 12: 0.72 }),
  rim: steps({ 3: 0.72, 6: 0.82, 11: 0.7, 14: 0.8 }),
  guira: steps({
    0: 0.88,
    2: 0.56,
    3: 0.68,
    4: 0.82,
    6: 0.58,
    7: 0.66,
    8: 0.86,
    10: 0.56,
    11: 0.68,
    12: 0.8,
    14: 0.58,
    15: 0.66,
  }),
  hatClosed: steps({ 0: 0.56, 3: 0.62, 6: 0.66, 8: 0.54, 11: 0.6, 14: 0.64 }),
  bass: steps({ 0: 0.96, 3: 0.76, 6: 0.84, 8: 0.92, 11: 0.74, 14: 0.82 }),
  bassNotes: bassNotes({ 0: 0, 3: 7, 6: 12, 8: 0, 11: 7, 14: 12 }),
  chord: steps({ 2: 0.62, 6: 0.78, 10: 0.6, 14: 0.76 }),
}

const CLASSIC_LAMBADA_LIFT: PatternGrid = {
  kick: steps({ 0: 1.0, 6: 0.74, 8: 0.96, 14: 0.72 }),
  sub: steps({ 0: 0.48, 8: 0.44 }),
  snare: steps({ 3: 0.68, 4: 0.8, 11: 0.66, 12: 0.78, 15: 0.56 }),
  rim: steps({ 3: 0.78, 6: 0.88, 11: 0.76, 14: 0.86 }),
  guira: steps({
    0: 0.92,
    2: 0.62,
    3: 0.74,
    4: 0.86,
    6: 0.64,
    7: 0.72,
    8: 0.9,
    10: 0.62,
    11: 0.74,
    12: 0.84,
    14: 0.64,
    15: 0.74,
  }),
  hatClosed: steps({ 0: 0.62, 3: 0.68, 6: 0.72, 8: 0.6, 11: 0.66, 14: 0.7 }),
  hatOpen: steps({ 6: 0.52, 14: 0.58 }),
  bass: steps({ 0: 1.0, 3: 0.82, 6: 0.88, 8: 0.96, 11: 0.8, 14: 0.88 }),
  bassNotes: bassNotes({ 0: 0, 3: 7, 6: 12, 8: 0, 11: 7, 14: 12 }),
  chord: steps({ 2: 0.68, 6: 0.84, 10: 0.66, 14: 0.82 }),
}

const CLASSIC_LAMBADA_HALFTIME: PatternGrid = {
  kick: steps({ 0: 0.94, 6: 0.56 }),
  sub: steps({ 0: 0.48 }),
  snare: steps({ 8: 0.64 }),
  rim: steps({ 3: 0.52, 6: 0.6, 11: 0.48, 14: 0.58 }),
  guira: steps({ 0: 0.56, 4: 0.46, 8: 0.52, 12: 0.44 }),
  hatClosed: steps({ 0: 0.46, 6: 0.5, 8: 0.44, 14: 0.48 }),
  bass: steps({ 0: 0.88, 6: 0.62, 8: 0.78 }),
  bassNotes: bassNotes({ 0: 0, 6: 7, 8: 0 }),
  chord: steps({ 0: 0.7, 6: 0.56 }),
}

export const ZOUK_LAMBADA_STYLES: readonly DanceStyleDefinition[] = [
  {
    id: 'club-zouk',
    family: 'zouk-lambada',
    name: 'Club Zouk Remix',
    shortName: 'Club Zouk',
    character: 'Deep 808 + R&B snap',
    meter: {
      beatsPerBar: 4,
      stepsPerBar: STEPS_PER_BAR,
      danceCountsPerBar: 8,
      defaultPhraseBars: 4,
    },
    tempo: {
      defaultBpm: 74,
      minBpm: 60,
      maxBpm: 96,
      sweetSpot: [70, 80],
      doubleTimeMultiplier: 2,
    },
    defaults: {
      energy: 0.72,
      bounce: 0.45,
      countingModeId: 'boom-chick',
      phraseFrequency: '32',
      breakStyle: 'hard-drop',
    },
    countingModes: ZOUK_LAMBADA_COUNTING_MODES,
    kit: {
      id: 'club-zouk-kit',
      kickFreqHz: 58,
      kickPitchStartHz: 152,
      kickDecaySec: 0.095,
      subTailSec: 0.16,
      rimFreqHz: 950,
      clapCutoffHz: 4200,
      hatCenterHz: 6430,
      hatRolloffHz: 10500,
      padCutoffHz: 1100,
      padDuckDepth: 0.62,
      bassCharacter: 'sub-808',
      vibeCharacter: 'lush-pad',
    },
    progression: CLUB_ZOUK_PROGRESSION,
    patterns: {
      base: CLUB_ZOUK_BASE,
      lift: CLUB_ZOUK_LIFT,
      halfTime: CLUB_ZOUK_HALFTIME,
    },
  },
  {
    id: 'cabo-lambada',
    family: 'zouk-lambada',
    name: 'Cabo-Lambada',
    shortName: 'Cabo-Lamba',
    character: 'Pure 3-3-2 driving groove',
    meter: {
      beatsPerBar: 4,
      stepsPerBar: STEPS_PER_BAR,
      danceCountsPerBar: 8,
      defaultPhraseBars: 2,
    },
    tempo: {
      defaultBpm: 88,
      minBpm: 72,
      maxBpm: 108,
      sweetSpot: [84, 92],
      doubleTimeMultiplier: 2,
    },
    defaults: {
      energy: 0.76,
      bounce: 0.65,
      countingModeId: 'boom-chick',
      phraseFrequency: '16',
      breakStyle: 'hesitation',
    },
    countingModes: ZOUK_LAMBADA_COUNTING_MODES,
    kit: {
      id: 'cabo-lambada-kit',
      kickFreqHz: 56,
      kickPitchStartHz: 160,
      kickDecaySec: 0.082,
      subTailSec: 0.085,
      rimFreqHz: 1020,
      clapCutoffHz: 4600,
      hatCenterHz: 6616,
      hatRolloffHz: 11800,
      padCutoffHz: 1320,
      padDuckDepth: 0.45,
      bassCharacter: 'tropical-pluck',
      vibeCharacter: 'bright-stab',
    },
    progression: CABO_LAMBADA_PROGRESSION,
    patterns: {
      base: CABO_LAMBADA_BASE,
      lift: CABO_LAMBADA_LIFT,
      halfTime: CABO_LAMBADA_HALFTIME,
    },
  },
  {
    id: 'social-zouk',
    family: 'zouk-lambada',
    name: 'Social Zouk',
    shortName: 'Social Zouk',
    character: 'Warm dark Cabo flow',
    meter: {
      beatsPerBar: 4,
      stepsPerBar: STEPS_PER_BAR,
      danceCountsPerBar: 8,
      defaultPhraseBars: 4,
    },
    tempo: {
      defaultBpm: 82,
      minBpm: 66,
      maxBpm: 102,
      sweetSpot: [76, 88],
      doubleTimeMultiplier: 2,
    },
    defaults: {
      energy: 0.62,
      bounce: 0.52,
      countingModeId: 'boom-chick',
      phraseFrequency: '32',
      breakStyle: 'random',
    },
    countingModes: ZOUK_LAMBADA_COUNTING_MODES,
    kit: {
      id: 'social-zouk-kit',
      kickFreqHz: 58.6,
      kickPitchStartHz: 145,
      kickDecaySec: 0.11,
      subTailSec: 0.14,
      rimFreqHz: 980,
      clapCutoffHz: 3600,
      hatCenterHz: 6320,
      hatRolloffHz: 9200,
      padCutoffHz: 950,
      padDuckDepth: 0.54,
      bassCharacter: 'warm-synth',
      vibeCharacter: 'rhodes',
    },
    progression: SOCIAL_ZOUK_PROGRESSION,
    patterns: {
      base: SOCIAL_ZOUK_BASE,
      lift: SOCIAL_ZOUK_LIFT,
      halfTime: SOCIAL_ZOUK_HALFTIME,
    },
  },
  {
    id: 'lyrical-flow',
    family: 'zouk-lambada',
    name: 'Lyrical Flow',
    shortName: 'Lyrical',
    character: 'Spacious breath & wave',
    meter: {
      beatsPerBar: 4,
      stepsPerBar: STEPS_PER_BAR,
      danceCountsPerBar: 8,
      defaultPhraseBars: 4,
    },
    tempo: {
      defaultBpm: 68,
      minBpm: 56,
      maxBpm: 84,
      sweetSpot: [62, 74],
      doubleTimeMultiplier: 2,
    },
    defaults: {
      energy: 0.52,
      bounce: 0.35,
      countingModeId: 'zouk-1-2and',
      phraseFrequency: '32',
      breakStyle: 'breath',
    },
    countingModes: ZOUK_LAMBADA_COUNTING_MODES,
    kit: {
      id: 'lyrical-flow-kit',
      kickFreqHz: 57,
      kickPitchStartHz: 138,
      kickDecaySec: 0.125,
      subTailSec: 0.24,
      rimFreqHz: 840,
      clapCutoffHz: 3200,
      hatCenterHz: 6300,
      hatRolloffHz: 9400,
      padCutoffHz: 950,
      padDuckDepth: 0.58,
      bassCharacter: 'sub-808',
      vibeCharacter: 'lush-pad',
    },
    progression: LYRICAL_FLOW_PROGRESSION,
    patterns: {
      base: LYRICAL_FLOW_BASE,
      lift: LYRICAL_FLOW_LIFT,
      halfTime: LYRICAL_FLOW_HALFTIME,
    },
  },
  {
    id: 'urban-rnb',
    family: 'zouk-lambada',
    name: 'Urban R&B Zouk',
    shortName: 'Urban R&B',
    character: 'Laid-back pocket & clap',
    meter: {
      beatsPerBar: 4,
      stepsPerBar: STEPS_PER_BAR,
      danceCountsPerBar: 8,
      defaultPhraseBars: 4,
    },
    tempo: {
      defaultBpm: 84,
      minBpm: 68,
      maxBpm: 104,
      sweetSpot: [78, 92],
      doubleTimeMultiplier: 2,
    },
    defaults: {
      energy: 0.68,
      bounce: 0.62,
      countingModeId: 'zouk-8',
      phraseFrequency: '32',
      breakStyle: 'hit-and-hold',
    },
    countingModes: ZOUK_LAMBADA_COUNTING_MODES,
    kit: {
      id: 'urban-rnb-kit',
      kickFreqHz: 57.5,
      kickPitchStartHz: 158,
      kickDecaySec: 0.092,
      subTailSec: 0.13,
      rimFreqHz: 910,
      clapCutoffHz: 4800,
      hatCenterHz: 6500,
      hatRolloffHz: 11200,
      padCutoffHz: 1220,
      padDuckDepth: 0.48,
      bassCharacter: 'rhodes-sub',
      vibeCharacter: 'rhodes',
    },
    progression: URBAN_RNB_PROGRESSION,
    patterns: {
      base: URBAN_RNB_BASE,
      lift: URBAN_RNB_LIFT,
      halfTime: URBAN_RNB_HALFTIME,
    },
  },
  {
    id: 'classic-lambada',
    family: 'zouk-lambada',
    name: 'Classic Lambada',
    shortName: 'Classic Lamba',
    character: 'Bright guira & fast drive',
    meter: {
      beatsPerBar: 4,
      stepsPerBar: STEPS_PER_BAR,
      danceCountsPerBar: 8,
      defaultPhraseBars: 2,
    },
    tempo: {
      defaultBpm: 94,
      minBpm: 80,
      maxBpm: 118,
      sweetSpot: [88, 102],
      doubleTimeMultiplier: 2,
    },
    defaults: {
      energy: 0.82,
      bounce: 0.7,
      countingModeId: 'lambada-123',
      phraseFrequency: '16',
      breakStyle: 'hesitation',
    },
    countingModes: ZOUK_LAMBADA_COUNTING_MODES,
    kit: {
      id: 'classic-lambada-kit',
      kickFreqHz: 56.5,
      kickPitchStartHz: 168,
      kickDecaySec: 0.08,
      subTailSec: 0.075,
      rimFreqHz: 1060,
      clapCutoffHz: 5200,
      hatCenterHz: 6650,
      hatRolloffHz: 12500,
      padCutoffHz: 1400,
      padDuckDepth: 0.38,
      bassCharacter: 'tropical-pluck',
      vibeCharacter: 'bright-stab',
    },
    progression: CLASSIC_LAMBADA_PROGRESSION,
    patterns: {
      base: CLASSIC_LAMBADA_BASE,
      lift: CLASSIC_LAMBADA_LIFT,
      halfTime: CLASSIC_LAMBADA_HALFTIME,
    },
  },
]
