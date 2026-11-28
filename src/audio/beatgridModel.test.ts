import { describe, expect, it } from 'vitest'
import { DEFAULT_STYLE_ID, getStyleById } from '../styles/registry'
import {
  getBeatgridBarLabel,
  resolveBeatgridBarRole,
  sampleBeatgridStep,
  type BeatgridLookaheadContext,
} from './beatgridModel'

const BASE_CTX: BeatgridLookaheadContext = {
  isPlaying: true,
  barInPhrase: 0,
  phraseBars: 4,
  phase: 'groove',
  activeEvent: null,
  upcomingPhraseEvent: 'hard-drop',
  queuedTrigger: null,
  manualRemainingBars: 0,
  phraseFrequency: '32',
}

describe('beatgridModel', () => {
  it('previews a manually armed pad immediately on bar +1', () => {
    expect(
      resolveBeatgridBarRole(1, { ...BASE_CTX, queuedTrigger: 'break', phraseFrequency: 'off' }),
    ).toBe('break')
    expect(
      resolveBeatgridBarRole(1, { ...BASE_CTX, queuedTrigger: 'drop', phraseFrequency: 'off' }),
    ).toBe('drop')
    expect(
      resolveBeatgridBarRole(1, { ...BASE_CTX, queuedTrigger: 'half-time', phraseFrequency: 'off' }),
    ).toBe('half-time')
  })

  it('previews phrase build and upcoming arrival across bar boundaries', () => {
    // Bar 2 of 4 -> next bar (bar 3) is hard-drop build
    expect(resolveBeatgridBarRole(1, { ...BASE_CTX, barInPhrase: 2 })).toBe('build')
    // Bar 3 of 4 -> next bar (new phrase bar 0) is drop arrival
    expect(resolveBeatgridBarRole(1, { ...BASE_CTX, barInPhrase: 3 })).toBe('drop')
    // When phrase events are off, stays in groove
    expect(
      resolveBeatgridBarRole(1, { ...BASE_CTX, barInPhrase: 3, phraseFrequency: 'off' }),
    ).toBe('groove')
  })

  it('continues 2-bar half-time preview on bar +1 during first half-time bar', () => {
    expect(
      resolveBeatgridBarRole(1, {
        ...BASE_CTX,
        phase: 'half-time',
        barInPhrase: 0,
        phraseBars: 4,
      }),
    ).toBe('half-time')
  })

  it('samples boom downbeats, break silence, and build cutout accurately', () => {
    const style = getStyleById(DEFAULT_STYLE_ID)
    expect(sampleBeatgridStep(style, 'groove', 0).tone).toBe('boom')
    expect(sampleBeatgridStep(style, 'groove', 3).tone).toBe('chick')

    // Break bar accents beat 1 and drops quiet until count 5 (step 8)
    expect(sampleBeatgridStep(style, 'break', 0).tone).toBe('event')
    expect(sampleBeatgridStep(style, 'break', 4).amplitude).toBeLessThan(0.2)
    expect(sampleBeatgridStep(style, 'break', 8).tone).toBe('boom')

    // Build bar ramps steps 10..13 then cuts out steps 14..15
    expect(sampleBeatgridStep(style, 'build', 12).tone).toBe('event')
    expect(sampleBeatgridStep(style, 'build', 14).amplitude).toBeLessThan(0.15)
  })

  it('maps bar roles to short uppercase beatgrid labels', () => {
    expect(getBeatgridBarLabel('break')).toBe('BREAK')
    expect(getBeatgridBarLabel('drop')).toBe('DROP')
    expect(getBeatgridBarLabel('half-time')).toBe('HALF-TIME')
    expect(getBeatgridBarLabel('turn')).toBe('PHRASE TURN')
    expect(getBeatgridBarLabel('groove')).toBeNull()
  })
})
