import { getStyleById } from '../styles/registry'
import { useTrainerStore } from '../store/useTrainerStore'
import type { PhraseFrequency } from '../types/music'
import { RangeSlider } from './RangeSlider'

const FREQUENCY_OPTIONS: readonly { value: PhraseFrequency; label: string; ariaLabel: string }[] = [
  { value: 'off', label: 'Off', ariaLabel: 'Phrase events off' },
  { value: '16', label: '16', ariaLabel: 'Every 16 counts' },
  { value: '32', label: '32', ariaLabel: 'Every 32 counts' },
  { value: 'surprise', label: 'Surprise', ariaLabel: 'Surprise phrase events' },
]

export function ControlsDeck() {
  const styleId = useTrainerStore((s) => s.styleId)
  const bpm = useTrainerStore((s) => s.bpm)
  const phraseFrequency = useTrainerStore((s) => s.phraseFrequency)

  const setBpm = useTrainerStore((s) => s.setBpm)
  const setPhraseFrequency = useTrainerStore((s) => s.setPhraseFrequency)

  const style = getStyleById(styleId)

  return (
    <section className="panel deck-panel" aria-labelledby="controls-heading">
      <div className="panel__head">
        <h2 id="controls-heading" className="panel__title">
          Tempo &amp; Phrasing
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
        </div>

        <div className="control-group">
          <span className="control-group__label" id="phrase-freq-label">
            Phrase events
          </span>
          <div className="segmented-row" role="group" aria-labelledby="phrase-freq-label">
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
