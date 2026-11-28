import { FREQUENCY_HINTS } from '../data/controlHints'
import { getStyleById } from '../styles/registry'
import { useTrainerStore } from '../store/useTrainerStore'
import type { PhraseFrequency } from '../types/music'
import { HintButton } from './HintButton'
import { RangeSlider } from './RangeSlider'

const FREQUENCY_OPTIONS: readonly { value: PhraseFrequency; label: string; ariaLabel: string }[] = [
  { value: 'off', label: 'Off', ariaLabel: 'Phrase events off' },
  { value: '16', label: '16', ariaLabel: 'Every 16 counts' },
  { value: '32', label: '32', ariaLabel: 'Every 32 counts' },
  { value: 'surprise', label: 'Surprise', ariaLabel: 'Surprise phrase events' },
]

function getEnergyLabel(percent: number): string {
  if (percent < 25) return 'Chill'
  if (percent < 55) return 'Groovy'
  if (percent < 82) return 'Club'
  return 'Peak'
}

export function ControlsDeck() {
  const styleId = useTrainerStore((s) => s.styleId)
  const bpm = useTrainerStore((s) => s.bpm)
  const energy = useTrainerStore((s) => s.energy)
  const phraseFrequency = useTrainerStore((s) => s.phraseFrequency)

  const setBpm = useTrainerStore((s) => s.setBpm)
  const setEnergy = useTrainerStore((s) => s.setEnergy)
  const setPhraseFrequency = useTrainerStore((s) => s.setPhraseFrequency)

  const style = getStyleById(styleId)
  const energyPct = Math.round(energy * 100)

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
        </div>

        <div className="feel-sliders feel-sliders--single">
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
      </div>
    </section>
  )
}
