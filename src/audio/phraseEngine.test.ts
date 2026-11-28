import { describe, expect, it } from 'vitest'
import type { ResolvedBreakStyle } from '../types/music'
import { PhraseEngine, type PhraseConfig, type StepDirective } from './phraseEngine'

function runSteps(
  engine: PhraseEngine,
  config: PhraseConfig,
  count: number,
): StepDirective[] {
  const out: StepDirective[] = []
  for (let i = 0; i < count; i += 1) {
    out.push(engine.nextStep(config))
  }
  return out
}

describe('PhraseEngine', () => {
  it('stays in groove with light bar-4 lift and no breaks when phraseFrequency is off', () => {
    const engine = new PhraseEngine()
    const config: PhraseConfig = {
      phraseFrequency: 'off',
      breakStyle: 'hard-drop',
      defaultPhraseBars: 4,
    }
    const steps = runSteps(engine, config, 128) // 2 full 4-bar phrases
    expect(steps.every((d) => d.activeEvent === null)).toBe(true)
    expect(steps.every((d) => d.countsUntilEvent === null)).toBe(true)
    expect(steps.every((d) => !d.muteDrums && !d.muteBass)).toBe(true)
    // Bar 3 (0-indexed) should be a gentle lift
    expect(steps[48].phase).toBe('lift')
    expect(steps[48].patternMode).toBe('lift')
    // Bar 0 of next phrase marks phrase completion
    expect(steps[64].phraseJustCompleted).toBe(true)
    expect(steps[0].phraseJustCompleted).toBe(false)
  })

  it('builds riser, snare fill, 2-step cutout, and beat-1 drop impact for hard-drop', () => {
    const engine = new PhraseEngine()
    const config: PhraseConfig = {
      phraseFrequency: '16',
      breakStyle: 'hard-drop',
      defaultPhraseBars: 2,
    }
    // Phrase 0: bar 0 (steps 0..15) groove, bar 1 (steps 16..31) build
    // Phrase 1: bar 0 (steps 32..47) drop
    const steps = runSteps(engine, config, 48)

    // Bar 1 build checks
    expect(steps[16].phase).toBe('build')
    expect(steps[16].riserStart).toBe(true)
    expect(steps[16].countsUntilEvent).toBe(8)
    expect(steps[24].countsUntilEvent).toBe(4) // step 8 of bar 1 -> "Drop in 4..."
    expect(steps[26].fillHit).toBe('snare-build') // step 10
    expect(steps[29].fillHit).toBe('snare-build') // step 13
    // 2-step silence cutout on steps 14..15
    expect(steps[30].muteDrums).toBe(true)
    expect(steps[30].muteBass).toBe(true)
    expect(steps[30].countsUntilEvent).toBe(1)
    expect(steps[31].muteDrums).toBe(true)

    // Phrase 1 Bar 0 Step 0 slams in with drop impact
    expect(steps[32].phase).toBe('drop')
    expect(steps[32].dropImpact).toBe(true)
    expect(steps[32].muteDrums).toBe(false)
    expect(steps[32].phraseJustCompleted).toBe(true)
  })

  it('mutes last 4 steps and snaps back on beat 1 for hesitation', () => {
    const engine = new PhraseEngine()
    const config: PhraseConfig = {
      phraseFrequency: '16',
      breakStyle: 'hesitation',
      defaultPhraseBars: 2,
    }
    const steps = runSteps(engine, config, 40)

    // Bar 1 steps 12..15 (indices 28..31) muted
    for (let i = 28; i <= 31; i += 1) {
      expect(steps[i].phase).toBe('break')
      expect(steps[i].muteDrums).toBe(true)
      expect(steps[i].muteBass).toBe(true)
    }
    // Bar 0 step 0 of new phrase (index 32) snaps back
    expect(steps[32].phase).toBe('drop')
    expect(steps[32].muteDrums).toBe(false)
    expect(steps[32].muteBass).toBe(false)
  })

  it('floats warm open pad for 8 steps then returns on count 5 for breath', () => {
    const engine = new PhraseEngine()
    const config: PhraseConfig = {
      phraseFrequency: '16',
      breakStyle: 'breath',
      defaultPhraseBars: 2,
    }
    const steps = runSteps(engine, config, 48)

    // Phrase 1 Bar 0 steps 0..7 (indices 32..39)
    for (let i = 32; i <= 39; i += 1) {
      expect(steps[i].phase).toBe('break')
      expect(steps[i].muteDrums).toBe(true)
      expect(steps[i].muteBass).toBe(true)
      expect(steps[i].muteChord).toBe(false)
      expect(steps[i].openPadFilter).toBe(true)
    }
    // Returns cleanly on step 8 (dance count 5, index 40)
    expect(steps[40].phase).toBe('groove')
    expect(steps[40].muteDrums).toBe(false)
    expect(steps[40].muteBass).toBe(false)
  })

  it('fires sharp beat-1 accent then full silence for 7 steps for hit-and-hold', () => {
    const engine = new PhraseEngine()
    const config: PhraseConfig = {
      phraseFrequency: '16',
      breakStyle: 'hit-and-hold',
      defaultPhraseBars: 2,
    }
    const steps = runSteps(engine, config, 48)

    // Step 0 of bar 0 (index 32): accented hit
    expect(steps[32].hitAndHoldAccent).toBe(true)
    expect(steps[32].phase).toBe('break')
    // Steps 1..7 (indices 33..39): total silence
    for (let i = 33; i <= 39; i += 1) {
      expect(steps[i].hitAndHoldAccent).toBe(false)
      expect(steps[i].muteDrums).toBe(true)
      expect(steps[i].muteBass).toBe(true)
      expect(steps[i].muteChord).toBe(true)
    }
    // Step 8 (index 40): groove returns
    expect(steps[40].phase).toBe('groove')
    expect(steps[40].muteDrums).toBe(false)
  })

  it('runs half-time for 2 bars in 32-count mode and 1 bar in 16-count mode', () => {
    const engine32 = new PhraseEngine()
    const config32: PhraseConfig = {
      phraseFrequency: '32',
      breakStyle: 'half-time',
      defaultPhraseBars: 4,
    }
    // Phrase 0 = 64 steps, Phrase 1 bars 0 & 1 = steps 64..95, bar 2 = steps 96..111
    const steps32 = runSteps(engine32, config32, 112)
    expect(steps32[64].phase).toBe('half-time')
    expect(steps32[64].patternMode).toBe('halfTime')
    expect(steps32[64].warmHalfTimeFilter).toBe(true)
    expect(steps32[80].phase).toBe('half-time') // bar 1 still half-time
    expect(steps32[96].phase).not.toBe('half-time') // bar 2 snaps back

    const engine16 = new PhraseEngine()
    const config16: PhraseConfig = {
      phraseFrequency: '16',
      breakStyle: 'half-time',
      defaultPhraseBars: 2,
    }
    const steps16 = runSteps(engine16, config16, 64)
    expect(steps16[32].phase).toBe('half-time') // phrase 1 bar 0
    expect(steps16[48].phase).not.toBe('half-time') // phrase 1 bar 1 approaches next
  })

  it('never picks the same random break style 3 times in a row even with biased RNG', () => {
    // Always returns 0 -> tries to pick index 0 every time
    const biasedEngine = new PhraseEngine(() => 0)
    const config: PhraseConfig = {
      phraseFrequency: '16',
      breakStyle: 'random',
      defaultPhraseBars: 2,
    }
    const events: ResolvedBreakStyle[] = []
    for (let phrase = 0; phrase < 40; phrase += 1) {
      const steps = runSteps(biasedEngine, config, 32)
      const arrival = steps[0].activeEvent
      if (arrival) {
        events.push(arrival)
      }
    }
    expect(events.length).toBeGreaterThan(30)
    for (let i = 2; i < events.length; i += 1) {
      const threeInARow = events[i] === events[i - 1] && events[i - 1] === events[i - 2]
      expect(threeInARow).toBe(false)
    }
  })

  it('varies between 2-bar and 4-bar phrases in surprise mode', () => {
    const engine = new PhraseEngine()
    const config: PhraseConfig = {
      phraseFrequency: 'surprise',
      breakStyle: 'random',
      defaultPhraseBars: 4,
    }
    const seenPhraseBars = new Set<number>()
    const steps = runSteps(engine, config, 512)
    for (const s of steps) {
      seenPhraseBars.add(s.phraseBars)
    }
    expect(seenPhraseBars.has(2)).toBe(true)
    expect(seenPhraseBars.has(4)).toBe(true)
  })

  it('quantizes manual triggers to the next bar boundary and supports cancellation', () => {
    const engine = new PhraseEngine()
    const config: PhraseConfig = {
      phraseFrequency: 'off',
      breakStyle: 'hard-drop',
      defaultPhraseBars: 4,
    }
    // Advance 4 steps into bar 0
    runSteps(engine, config, 4)

    // Arm a drop mid-bar
    engine.queueManualTrigger('drop')
    const midBarSteps = runSteps(engine, config, 12) // steps 4..15
    expect(midBarSteps[0].queuedTrigger).toBe('drop')
    expect(midBarSteps[0].countsUntilEvent).toBe(6) // step 4 -> count 3 -> 6 counts left
    expect(midBarSteps[0].phase).toBe('build')
    expect(midBarSteps[10].muteDrums).toBe(true) // step 14 cutout

    // Next bar step 0 fires drop and clears queue
    const nextBarStep0 = engine.nextStep(config)
    expect(nextBarStep0.phase).toBe('drop')
    expect(nextBarStep0.dropImpact).toBe(true)
    expect(nextBarStep0.queuedTrigger).toBeNull()

    // Test cancellation before bar boundary
    engine.queueManualTrigger('half-time')
    expect(engine.getQueuedTrigger()).toBe('half-time')
    engine.clearManualTrigger()
    expect(engine.getQueuedTrigger()).toBeNull()
    runSteps(engine, config, 15) // finish bar 1
    const bar2Step0 = engine.nextStep(config)
    expect(bar2Step0.phase).toBe('groove')
  })
})
