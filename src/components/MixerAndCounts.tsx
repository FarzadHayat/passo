import { useEffect, useState } from 'react'
import { grooveEngine } from '../audio/GrooveEngine'
import { CUE_HINTS, STAGE_HINTS } from '../data/controlHints'
import { getStyleById } from '../styles/registry'
import { useTrainerStore } from '../store/useTrainerStore'
import type { CueMode, LayerId, PatternGrid, SectionPhase } from '../types/music'
import { HintButton } from './HintButton'
import { RangeSlider } from './RangeSlider'

const CUE_OPTIONS: readonly { value: CueMode; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'downbeat', label: 'Downbeat' },
  { value: 'full', label: 'Full' },
]

const LAYER_META: readonly {
  id: LayerId
  label: string
  accent: 'boom' | 'chick' | 'break'
}[] = [
  { id: 'boom', label: 'Boom', accent: 'boom' },
  { id: 'chick', label: 'Chick-Chick', accent: 'chick' },
  { id: 'bass', label: 'Bass', accent: 'boom' },
  { id: 'vibe', label: 'Vibe', accent: 'chick' },
  { id: 'cue', label: 'Cue', accent: 'break' },
]

const STEP_INDICES = Array.from({ length: 16 }, (_, idx) => idx)

function maxAtStep(tracks: readonly (readonly number[] | undefined)[], step: number): number {
  let peak = 0
  for (const track of tracks) {
    const val = track?.[step] ?? 0
    if (val > peak) peak = val
  }
  return peak
}

function activePatternForPhase(
  patterns: { base: PatternGrid; lift: PatternGrid; halfTime: PatternGrid },
  phase: SectionPhase,
): PatternGrid {
  if (phase === 'half-time') return patterns.halfTime
  if (phase === 'lift' || phase === 'drop') return patterns.lift
  return patterns.base
}

export function MixerAndCounts() {
  const styleId = useTrainerStore((s) => s.styleId)
  const countingModeId = useTrainerStore((s) => s.countingModeId)
  const cueMode = useTrainerStore((s) => s.cueMode)
  const mix = useTrainerStore((s) => s.mix)
  const masterVolume = useTrainerStore((s) => s.masterVolume)
  const showStepGrid = useTrainerStore((s) => s.showStepGrid)
  const isPlaying = useTrainerStore((s) => s.isPlaying)

  const setCountingMode = useTrainerStore((s) => s.setCountingMode)
  const setCueMode = useTrainerStore((s) => s.setCueMode)
  const setLayerLevel = useTrainerStore((s) => s.setLayerLevel)
  const toggleLayerMute = useTrainerStore((s) => s.toggleLayerMute)
  const soloLayer = useTrainerStore((s) => s.soloLayer)
  const setMasterVolume = useTrainerStore((s) => s.setMasterVolume)
  const toggleStepGrid = useTrainerStore((s) => s.toggleStepGrid)

  const [gridTelemetry, setGridTelemetry] = useState<{ step: number; phase: SectionPhase }>({
    step: -1,
    phase: 'groove',
  })

  useEffect(() => {
    if (!showStepGrid || !isPlaying) {
      setGridTelemetry({ step: -1, phase: 'groove' })
      return
    }

    let rafId = 0
    let lastStep = -1
    let lastPhase: SectionPhase = 'groove'

    const tick = () => {
      const t = grooveEngine.getTelemetry()
      if (t.stepInBar !== lastStep || t.phase !== lastPhase) {
        lastStep = t.stepInBar
        lastPhase = t.phase
        setGridTelemetry({ step: t.stepInBar, phase: t.phase })
      }
      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(rafId)
    }
  }, [showStepGrid, isPlaying])

  const style = getStyleById(styleId)
  const pattern = activePatternForPhase(style.patterns, gridTelemetry.phase)
  const masterPct = Math.round(masterVolume * 100)

  const gridRows = [
    {
      id: 'boom',
      label: 'Boom',
      tone: 'boom' as const,
      values: STEP_INDICES.map((step) => maxAtStep([pattern.kick, pattern.sub], step)),
    },
    {
      id: 'chick',
      label: 'Chick',
      tone: 'chick' as const,
      values: STEP_INDICES.map((step) =>
        maxAtStep([pattern.rim, pattern.snare, pattern.clap], step),
      ),
    },
    {
      id: 'groove',
      label: 'Groove',
      tone: 'neutral' as const,
      values: STEP_INDICES.map((step) =>
        maxAtStep(
          [pattern.hatClosed, pattern.hatOpen, pattern.shaker, pattern.guira, pattern.bass],
          step,
        ),
      ),
    },
  ]

  return (
    <section className="panel mixer-panel" aria-labelledby="mixer-heading">
      <div className="panel__head">
        <h2 id="mixer-heading" className="panel__title">
          Counts &amp; Mix
        </h2>

        <HintButton
          className="ghost-btn"
          aria-expanded={showStepGrid}
          onClick={toggleStepGrid}
          hintTitle={STAGE_HINTS.patternGrid.title}
          hint={STAGE_HINTS.patternGrid.body}
        >
          {showStepGrid ? 'Hide pattern' : 'Show pattern'}
        </HintButton>
      </div>

      <div className="mixer-stack">
        {showStepGrid && (
          <div
            className="step-grid-wrap"
            role="region"
            aria-label="16-step groove pattern"
            tabIndex={0}
          >
            <div className="step-grid">
              <div className="step-grid__header" aria-hidden="true">
                <span className="step-grid__row-name" />
                {STEP_INDICES.map((step) => {
                  const isTresillo =
                    step === 0 || step === 3 || step === 6 || step === 8 || step === 11 || step === 14
                  return (
                    <span
                      key={step}
                      className="step-grid__col-label"
                      data-tresillo={isTresillo ? 'true' : 'false'}
                      data-current={gridTelemetry.step === step ? 'true' : 'false'}
                    >
                      {step % 2 === 0 ? step / 2 + 1 : ''}
                    </span>
                  )
                })}
              </div>

              {gridRows.map((row) => (
                <div key={row.id} className="step-grid__row">
                  <span className="step-grid__row-name">{row.label}</span>
                  {row.values.map((velocity, step) => {
                    const hit = velocity > 0.05
                    const strong = velocity >= 0.72
                    const isCurrent = gridTelemetry.step === step
                    return (
                      <span
                        key={step}
                        className="step-cell"
                        data-tone={row.tone}
                        data-hit={hit ? (strong ? 'strong' : 'soft') : 'rest'}
                        data-current={isCurrent ? 'true' : 'false'}
                        data-beat={step % 4 === 0 ? 'true' : 'false'}
                      />
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="control-group">
          <span className="control-group__label" id="count-mode-label">
            Count display
          </span>
          <div className="pill-grid pill-grid--counts" role="group" aria-labelledby="count-mode-label">
            {style.countingModes.map((mode) => (
              <button
                key={mode.id}
                type="button"
                className="pill-btn"
                aria-pressed={countingModeId === mode.id}
                onClick={() => setCountingMode(mode.id)}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        <div className="control-group">
          <span className="control-group__label" id="cue-mode-label">
            Count cue
          </span>
          <div className="segmented-row" role="group" aria-labelledby="cue-mode-label">
            {CUE_OPTIONS.map((option) => {
              const hint = CUE_HINTS[option.value]
              return (
                <HintButton
                  key={option.value}
                  className="seg-btn"
                  aria-pressed={cueMode === option.value}
                  onClick={() => setCueMode(option.value)}
                  hintTitle={hint.title}
                  hint={hint.body}
                >
                  {option.label}
                </HintButton>
              )
            })}
          </div>
        </div>

        <div className="mixer-layers" role="group" aria-label="Layer mix">
          {LAYER_META.map(({ id, label, accent }) => {
            const channel = mix[id]
            const pct = Math.round(channel.level * 100)
            const isSolo =
              !channel.muted &&
              LAYER_META.every((item) => item.id === id || mix[item.id].muted)
            return (
              <div
                key={id}
                className="mixer-channel"
                data-muted={channel.muted ? 'true' : 'false'}
              >
                <div className="mixer-channel__actions">
                  <HintButton
                    className="channel-btn"
                    aria-pressed={channel.muted}
                    aria-label={channel.muted ? `Unmute ${label}` : `Mute ${label}`}
                    data-kind="mute"
                    onClick={() => toggleLayerMute(id)}
                    hintTitle={STAGE_HINTS.mute.title}
                    hint={STAGE_HINTS.mute.body}
                  >
                    M
                  </HintButton>
                  <HintButton
                    className="channel-btn"
                    aria-pressed={isSolo}
                    aria-label={isSolo ? `Unsolo ${label}` : `Solo ${label}`}
                    data-kind="solo"
                    onClick={() => soloLayer(id)}
                    hintTitle={STAGE_HINTS.solo.title}
                    hint={STAGE_HINTS.solo.body}
                  >
                    S
                  </HintButton>
                </div>

                <div className="mixer-channel__slider">
                  <RangeSlider
                    label={label}
                    value={pct}
                    min={0}
                    max={100}
                    step={1}
                    valueText={channel.muted ? 'Muted' : `${pct}%`}
                    accent={accent}
                    compact
                    onChange={(val) => setLayerLevel(id, val / 100)}
                  />
                </div>
              </div>
            )
          })}
        </div>

        <div className="master-volume">
          <RangeSlider
            label="Master"
            value={masterPct}
            min={0}
            max={100}
            step={1}
            valueText={`${masterPct}%`}
            accent="neutral"
            compact
            onChange={(val) => setMasterVolume(val / 100)}
          />
        </div>
      </div>
    </section>
  )
}
