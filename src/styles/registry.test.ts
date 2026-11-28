import { describe, expect, it } from 'vitest'
import type { DanceStyleDefinition, PatternGrid } from '../types/music'
import {
  DANCE_FAMILIES,
  DEFAULT_STYLE_ID,
  getAllStyles,
  getStyleById,
  getStylesByFamily,
  registerDanceStyle,
} from './registry'

function assertValidPattern(grid: PatternGrid): void {
  expect(grid.kick).toHaveLength(16)
  const optionalTracks = [
    grid.sub,
    grid.rim,
    grid.snare,
    grid.clap,
    grid.hatClosed,
    grid.hatOpen,
    grid.shaker,
    grid.guira,
    grid.bass,
    grid.chord,
  ]
  for (const track of optionalTracks) {
    if (track) {
      expect(track).toHaveLength(16)
      for (const vel of track) {
        expect(vel).toBeGreaterThanOrEqual(0)
        expect(vel).toBeLessThanOrEqual(1)
      }
    }
  }
  if (grid.bassNotes) {
    expect(grid.bassNotes).toHaveLength(16)
  }
}

describe('Style Registry', () => {
  it('registers all 6 Zouk & Lambada styles slow to fast and declares future dance families', () => {
    const zoukStyles = getStylesByFamily('zouk-lambada')
    expect(zoukStyles.map((s) => s.id)).toEqual([
      'lyrical-flow',
      'club-zouk',
      'social-zouk',
      'urban-rnb',
      'cabo-lambada',
      'classic-lambada',
    ])
    for (let i = 1; i < zoukStyles.length; i += 1) {
      expect(zoukStyles[i]!.tempo.defaultBpm).toBeGreaterThanOrEqual(
        zoukStyles[i - 1]!.tempo.defaultBpm,
      )
    }

    const availableFamilies = DANCE_FAMILIES.filter((f) => f.available)
    const futureFamilies = DANCE_FAMILIES.filter((f) => !f.available)
    expect(availableFamilies.map((f) => f.id)).toEqual(['zouk-lambada'])
    expect(futureFamilies.length).toBeGreaterThanOrEqual(3)
  })

  it('validates every style has coherent tempo bounds, 16-step grids, 4-bar progressions, and 4 counting modes', () => {
    for (const style of getAllStyles()) {
      expect(style.meter.stepsPerBar).toBe(16)
      expect(style.meter.danceCountsPerBar).toBe(8)
      expect(style.progression).toHaveLength(4)

      expect(style.tempo.minBpm).toBeLessThanOrEqual(style.tempo.sweetSpot[0])
      expect(style.tempo.sweetSpot[0]).toBeLessThanOrEqual(style.tempo.defaultBpm)
      expect(style.tempo.defaultBpm).toBeLessThanOrEqual(style.tempo.sweetSpot[1])
      expect(style.tempo.sweetSpot[1]).toBeLessThanOrEqual(style.tempo.maxBpm)

      assertValidPattern(style.patterns.base)
      assertValidPattern(style.patterns.lift)
      assertValidPattern(style.patterns.halfTime)

      expect(style.countingModes.map((m) => m.id)).toEqual([
        'boom-chick',
        'zouk-1-2and',
        'zouk-8',
        'lambada-123',
      ])
      for (const mode of style.countingModes) {
        expect(mode.label).not.toContain('\u00b7')
        expect(mode.label).not.toContain('\u2014')
      }
      expect(
        style.countingModes.some((m) => m.id === style.defaults.countingModeId),
      ).toBe(true)
    }
  })

  it('keeps Cabo-Lambada steps 4 and 12 clean in high percussion and clap for pure 3-3-2 bounce', () => {
    const cabo = getStyleById('cabo-lambada')
    for (const grid of [cabo.patterns.base, cabo.patterns.lift]) {
      expect(grid.clap).toBeUndefined()
      expect(grid.hatClosed?.[4] ?? 0).toBe(0)
      expect(grid.hatClosed?.[12] ?? 0).toBe(0)
      expect(grid.guira?.[4] ?? 0).toBe(0)
      expect(grid.guira?.[12] ?? 0).toBe(0)
      // Strong 3-3-2 accents on 3, 6, 11, 14
      expect(grid.rim?.[3]).toBeGreaterThan(0.8)
      expect(grid.rim?.[6]).toBeGreaterThan(0.8)
      expect(grid.rim?.[11]).toBeGreaterThan(0.8)
      expect(grid.rim?.[14]).toBeGreaterThan(0.8)
      // Kick pickups on 6 and 14
      expect(grid.kick[6]).toBeGreaterThan(0.5)
      expect(grid.kick[14]).toBeGreaterThan(0.5)
    }
  })

  it('falls back to DEFAULT_STYLE_ID when looking up an unknown style id', () => {
    expect(getStyleById('does-not-exist').id).toBe(DEFAULT_STYLE_ID)
    expect(DEFAULT_STYLE_ID).toBe('club-zouk')
  })

  it('allows registering new styles declaratively without touching engine code', () => {
    const club = getStyleById('club-zouk')
    const custom: DanceStyleDefinition = {
      ...club,
      id: 'test-bachata-sensual',
      family: 'bachata',
      name: 'Bachata Sensual',
      shortName: 'Bachata',
    }
    registerDanceStyle(custom)
    expect(getStyleById('test-bachata-sensual').family).toBe('bachata')
    expect(getStylesByFamily('bachata').map((s) => s.id)).toContain(
      'test-bachata-sensual',
    )
  })
})
