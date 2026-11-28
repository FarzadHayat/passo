import { BREAK_STYLE_HINTS, FREQUENCY_HINTS, STAGE_HINTS } from '../data/controlHints'
import { getStyleById } from '../styles/registry'
import { useTrainerStore } from '../store/useTrainerStore'
import type { BreakStyle, PhraseFrequency } from '../types/music'
import { HintButton } from './HintButton'
import { RangeSlider } from './RangeSlider'

const FREQUENCY_OPTIONS: readonly { value: PhraseFrequency; label: string; ariaLabel: string }[] = [
  { value: 'off', label: 'Off', ariaLabel: 'Phrase events off' },
  { value: '16', label: '16', ariaLabel: 'Every 16 counts' },
  { value: '32', label: '32', ariaLabel: 'Every 32 counts' },
  { value: 'surprise', label: 'Surprise', ariaLabel: 'Surprise phrase events' },
]

const BREAK_OPTIONS: readonly { value: BreakStyle; label: string }[] = [
  { value: 'hard-drop', label: 'Hard drop' },
  { value: 'hesitation', label: 'Hesitation' },
  { value: 'breath', label: 'Breath' },
  { value: 'hit-and-hold', label: 'Hit & hold' },
  { value: 'half-time', label: 'Half-time' },
  { value: 'random', label: 'Random' },
]

const RAMP_STEPS: readonly number[] = [1, 2, 4]

function getEnergyLabel(percent: number): string {
  if (percent < 25) return 'Chill'
  if (percent < 55) return 'Groovy'
  if (percent < 82) return 'Club'
  return 'Peak'
}

function getBounceLabel(percent: number): string {
  if (percent < 30) return 'Straight'
  if (percent < 70) return 'Pocket'
  return 'Elastic'
}

export function ControlsDeck() {
  const styleId = useTrainerStore((s) => s.styleId)
  const bpm = useTrainerStore((s) => s.bpm)
  const energy = useTrainerStore((s) => s.energy)
  const bounce = useTrainerStore((s) => s.bounce)
  const phraseFrequency = useTrainerStore((s) => s.phraseFrequency)
  const breakStyle = useTrainerStore((s) => s.breakStyle)
  const tempoRamp = useTrainerStore((s) => s.tempoRamp)
  const viewMode = useTrainerStore((s) => s.viewMode)
  const isStudio = viewMode === 'studio'

  const setBpm = useTrainerStore((s) => s.setBpm)
  const setEnergy = useTrainerStore((s) => s.setEnergy)
  const setBounce = useTrainerStore((s) => s.setBounce)
  const setPhraseFrequency = useTrainerStore((s) => s.setPhraseFrequency)
  const setBreakStyle = useTrainerStore((s) => s.setBreakStyle)
  const setTempoRamp = useTrainerStore((s) => s.setTempoRamp)

  const style = getStyleById(styleId)
  const energyPct = Math.round(energy * 100)
  const bouncePct = Math.round(bounce * 100)

  return (
    <section className="panel deck-panel" aria-labelledby="controls-heading">
      <div className="panel__head">
        <h2 id="controls-heading" className="panel__title">
          Feel &amp; Phrasing
        </h2>
      </div>

      <div className="deck-stack">
        <div className="tempo-block">
          <RangeSlider
            label="Tempo"
            value={bpm}
            min={style.tempo.minBpm}
            max={style.tempo.maxBpm}
            step={1}
            sweetSpot={style.tempo.sweetSpot}
            valueText={`${bpm} BPM`}
            accent="boom"
            onChange={setBpm}
          />

          {isStudio && (
            <div className="ramp-bar">
              <HintButton
                className="pill-toggle"
                aria-pressed={tempoRamp.enabled}
                onClick={() => setTempoRamp({ enabled: !tempoRamp.enabled })}
                hintTitle={STAGE_HINTS.tempoRamp.title}
                hint={STAGE_HINTS.tempoRamp.body}
              >
                <span className="pill-toggle__dot" aria-hidden="true" />
                <span>Tempo ramp</span>
              </HintButton>

              {tempoRamp.enabled && (
                <div className="ramp-controls">
                  <div className="ramp-step-group" role="group" aria-label="BPM increase per phrase">
                    {RAMP_STEPS.map((stepVal) => (
                      <button
                        key={stepVal}
                        type="button"
                        className="mini-chip"
                        aria-pressed={tempoRamp.stepBpm === stepVal}
                        onClick={() => setTempoRamp({ stepBpm: stepVal })}
                      >
                        +{stepVal}
                      </button>
                    ))}
                  </div>

                  <div className="ramp-max-stepper" role="group" aria-label="Ramp target BPM">
                    <span className="ramp-max-stepper__label">Max</span>
                    <button
                      type="button"
                      className="mini-chip"
                      onClick={() => setTempoRamp({ maxBpm: tempoRamp.maxBpm - 2 })}
                      aria-label="Decrease target BPM"
                    >
                      -
                    </button>
                    <span className="ramp-max-stepper__value">{tempoRamp.maxBpm}</span>
                    <button
                      type="button"
                      className="mini-chip"
                      onClick={() => setTempoRamp({ maxBpm: tempoRamp.maxBpm + 2 })}
                      aria-label="Increase target BPM"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className={isStudio ? 'feel-sliders' : 'feel-sliders feel-sliders--single'}>
          <RangeSlider
            label="Energy"
            value={energyPct}
            min={0}
            max={100}
            step={1}
            valueText={`${energyPct}% ${getEnergyLabel(energyPct)}`}
            accent="chick"
            onChange={(val) => setEnergy(val / 100)}
          />

          {isStudio && (
            <RangeSlider
              label="Bounce"
              value={bouncePct}
              min={0}
              max={100}
              step={1}
              valueText={`${bouncePct}% ${getBounceLabel(bouncePct)}`}
              accent="chick"
              onChange={(val) => setBounce(val / 100)}
            />
          )}
        </div>

        <div className="control-group">
          <span className="control-group__label" id="phrase-freq-label">
            Phrase events
          </span>
          <div className="segmented-row" role="group" aria-labelledby="phrase-freq-label">
            {FREQUENCY_OPTIONS.map((option) => {
              const hint = FREQUENCY_HINTS[option.value]
              return (
                <HintButton
                  key={option.value}
                  className="seg-btn"
                  aria-label={option.ariaLabel}
                  aria-pressed={phraseFrequency === option.value}
                  onClick={() => setPhraseFrequency(option.value)}
                  hintTitle={hint.title}
                  hint={hint.body}
                >
                  {option.label}
                </HintButton>
              )
            })}
          </div>
        </div>

        {isStudio && (
          <div className="control-group">
            <span className="control-group__label" id="break-style-label">
              Break style
            </span>
            <div className="pill-grid" role="group" aria-labelledby="break-style-label">
              {BREAK_OPTIONS.map((option) => {
                const hint = BREAK_STYLE_HINTS[option.value]
                return (
                  <HintButton
                    key={option.value}
                    className="pill-btn"
                    aria-pressed={breakStyle === option.value}
                    onClick={() => setBreakStyle(option.value)}
                    hintTitle={hint.title}
                    hint={hint.body}
                  >
                    {option.label}
                  </HintButton>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
