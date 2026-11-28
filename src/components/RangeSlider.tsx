import { useId, type CSSProperties, type FormEvent } from 'react'

export interface RangeSliderProps {
  id?: string
  label: string
  value: number
  min: number
  max: number
  step?: number
  valueText: string
  onChange: (value: number) => void
  sweetSpot?: readonly [number, number]
  accent?: 'boom' | 'chick' | 'break' | 'neutral'
  disabled?: boolean
  compact?: boolean
}

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, value))
}

export function RangeSlider({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  valueText,
  onChange,
  sweetSpot,
  accent = 'boom',
  disabled = false,
  compact = false,
}: RangeSliderProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId

  const sliderStyle = {
    '--attr-min': String(min),
    '--attr-max': String(max),
    '--control-value': String(value),
  } as CSSProperties

  const handleInput = (event: FormEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    input.style.setProperty('--attr-min', input.min || String(min))
    input.style.setProperty('--attr-max', input.max || String(max))
    input.style.setProperty('--control-value', input.value)
    const numeric = Number(input.value)
    if (Number.isFinite(numeric)) {
      onChange(numeric)
    }
  }

  let sweetStartPct = 0
  let sweetWidthPct = 0
  if (sweetSpot && max > min) {
    const span = max - min
    sweetStartPct = clampPercent(((sweetSpot[0] - min) / span) * 100)
    const sweetEndPct = clampPercent(((sweetSpot[1] - min) / span) * 100)
    sweetWidthPct = Math.max(0, sweetEndPct - sweetStartPct)
  }

  return (
    <div
      className={`range-field${compact ? ' range-field--compact' : ''}`}
      data-accent={accent}
    >
      <div className="range-field__header">
        <label className="range-field__label" htmlFor={inputId}>
          {label}
        </label>
        <output className="range-field__value" htmlFor={inputId}>
          {valueText}
        </output>
      </div>

      <div className="range-field__track-wrap">
        {sweetSpot && sweetWidthPct > 0 && (
          <div className="range-field__sweet-spot-layer" aria-hidden="true">
            <span
              className="range-field__sweet-spot"
              style={{
                insetInlineStart: `${sweetStartPct}%`,
                inlineSize: `${sweetWidthPct}%`,
              }}
            />
          </div>
        )}

        <input
          id={inputId}
          type="range"
          className="range-slider"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          aria-valuetext={valueText}
          style={sliderStyle}
          onInput={handleInput}
          onChange={() => {
            // Handled via onInput for immediate cross-browser track sync.
          }}
        />
      </div>
    </div>
  )
}
