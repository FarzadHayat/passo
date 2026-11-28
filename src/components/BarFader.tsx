import { useId, type CSSProperties, type FormEvent } from 'react'

export interface BarFaderProps {
  label: string
  value: number
  min: number
  max: number
  step?: number
  valueDisplay: string
  valueUnit?: string
  valueText: string
  accent?: 'boom' | 'chick'
  sweetSpot?: readonly [number, number]
  onChange: (value: number) => void
}

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, value))
}

export function BarFader({
  label,
  value,
  min,
  max,
  step = 1,
  valueDisplay,
  valueUnit,
  valueText,
  accent = 'boom',
  sweetSpot,
  onChange,
}: BarFaderProps) {
  const inputId = useId()
  const span = max > min ? max - min : 1
  const fillPct = clampPercent(((value - min) / span) * 100)

  let sweetStartPct = 0
  let sweetWidthPct = 0
  if (sweetSpot && max > min) {
    sweetStartPct = clampPercent(((sweetSpot[0] - min) / span) * 100)
    const sweetEndPct = clampPercent(((sweetSpot[1] - min) / span) * 100)
    sweetWidthPct = Math.max(0, sweetEndPct - sweetStartPct)
  }

  const faderStyle = {
    '--fader-pct': `${fillPct}%`,
  } as CSSProperties

  const handleInput = (event: FormEvent<HTMLInputElement>) => {
    const numeric = Number(event.currentTarget.value)
    if (Number.isFinite(numeric)) {
      onChange(numeric)
    }
  }

  return (
    <div className="bar-fader" data-accent={accent} style={faderStyle}>
      {sweetSpot && sweetWidthPct > 0 && (
        <span
          className="bar-fader__sweet"
          aria-hidden="true"
          style={{
            insetInlineStart: `${sweetStartPct}%`,
            inlineSize: `${sweetWidthPct}%`,
          }}
        />
      )}

      <span className="bar-fader__fill" aria-hidden="true" />

      <label className="bar-fader__label" htmlFor={inputId}>
        {label}
      </label>

      <output className="bar-fader__value" htmlFor={inputId}>
        <span>{valueDisplay}</span>
        {valueUnit && <small className="bar-fader__unit">{valueUnit}</small>}
      </output>

      <input
        id={inputId}
        type="range"
        className="bar-fader__input"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={valueText}
        onInput={handleInput}
        onChange={() => {
          // Handled via onInput for immediate touch scrubbing.
        }}
      />
    </div>
  )
}
