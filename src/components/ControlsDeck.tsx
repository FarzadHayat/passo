import { getStyleById } from '../styles/registry'
import { useTrainerStore } from '../store/useTrainerStore'
import type { PhraseFrequency } from '../types/music'
import { MusicControls } from './MusicControls'
import { RangeSlider } from './RangeSlider'

const FREQUENCY_OPTIONS: readonly { value: PhraseFrequency; label: string; ariaLabel: string }[] = [
  { value: 'off', label: 'Off', ariaLabel: 'Phrase events off' },
  { value: '16', label: '16', ariaLabel: 'Every 16 counts' },
  { value: '32', label: '32', ariaLabel: 'Every 32 counts' },
  { value: 'surprise', label: 'Surprise', ariaLabel: 'Surprise phrase events' },
]

const RAMP_STEPS: readonly number[] = [1, 2, 4]

export function ControlsDeck() {
  const styleId = useTrainerStore((s) => s.styleId)
  const bpm = useTrainerStore((s) => s.bpm)
  const phraseFrequency = useTrainerStore((s) => s.phraseFrequency)
  const tempoRamp = useTrainerStore((s) => s.tempoRamp)

  const setBpm = useTrainerStore((s) => s.setBpm)
  const setPhraseFrequency = useTrainerStore((s) => s.setPhraseFrequency)
  const setTempoRamp = useTrainerStore((s) => s.setTempoRamp)

  const isMusic = useTrainerStore((s) => s.source === 'music')
  const style = getStyleById(styleId)

  if (isMusic) {
    return (
      <section className="panel deck-panel" aria-labelledby="controls-heading">
        <h2 id="controls-heading" className="sr-only">
          Practice Setup
        </h2>
        <div className="deck-stack">
          <MusicControls />
        </div>
      </section>
    )
  }

  return (
    <section className="panel deck-panel" aria-labelledby="controls-heading">
      <h2 id="controls-heading" className="sr-only">
        Practice Setup
      </h2>

      <div className="deck-stack">
        <div className="tempo-block">
          <div data-tour-target="tempo">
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
          </div>

          <div className="ramp-bar" role="group" aria-label="Tempo ramp">
            <button
              type="button"
              className="pill-toggle"
              data-tour-target="ramp"
              aria-pressed={tempoRamp.enabled}
              onClick={() => setTempoRamp({ enabled: !tempoRamp.enabled })}
            >
              <span className="pill-toggle__dot" aria-hidden="true" />
              <span>Ramp</span>
            </button>

            {tempoRamp.enabled ? (
              <div className="ramp-controls">
                <div className="ramp-step-group" role="group" aria-label="BPM increase per phrase">
                  {RAMP_STEPS.map((stepVal) => (
                    <button
                      key={stepVal}
                      type="button"
                      className="mini-chip"
                      aria-label={`+${stepVal} BPM per phrase`}
                      aria-pressed={tempoRamp.stepBpm === stepVal}
                      onClick={() => setTempoRamp({ stepBpm: stepVal })}
                    >
                      +{stepVal}
                    </button>
                  ))}
                </div>

                <div className="ramp-max-stepper" role="group" aria-label="Ramp max BPM">
                  <span className="ramp-max-stepper__label">Max</span>
                  <button
                    type="button"
                    className="mini-chip"
                    onClick={() => setTempoRamp({ maxBpm: tempoRamp.maxBpm - 2 })}
                    aria-label="Decrease ramp max BPM"
                  >
                    -
                  </button>
                  <span className="ramp-max-stepper__value">{tempoRamp.maxBpm}</span>
                  <button
                    type="button"
                    className="mini-chip"
                    onClick={() => setTempoRamp({ maxBpm: tempoRamp.maxBpm + 2 })}
                    aria-label="Increase ramp max BPM"
                  >
                    +
                  </button>
                </div>
              </div>
            ) : (
              <span className="ramp-hint">Auto-speed per phrase</span>
            )}
          </div>
        </div>

        <div className="control-group">
          <span className="control-group__label" id="phrase-freq-label">
            Phrasing
          </span>
          <div
            className="segmented-row"
            data-tour-target="phrasing"
            role="group"
            aria-labelledby="phrase-freq-label"
          >
            {FREQUENCY_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className="seg-btn"
                aria-label={option.ariaLabel}
                aria-pressed={phraseFrequency === option.value}
                onClick={() => setPhraseFrequency(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
