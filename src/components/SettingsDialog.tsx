import { useEffect, useRef } from 'react'
import { CUE_HINTS, STAGE_HINTS } from '../data/controlHints'
import { getStyleById } from '../styles/registry'
import { useTrainerStore } from '../store/useTrainerStore'
import type { CueMode, LayerId } from '../types/music'
import { HintButton } from './HintButton'
import { RangeSlider } from './RangeSlider'

export interface SettingsDialogProps {
  open: boolean
  onClose: () => void
}

const CUE_OPTIONS: readonly { value: CueMode; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'downbeat', label: 'Downbeat' },
  { value: 'full', label: 'Full' },
]

const RAMP_STEPS: readonly number[] = [1, 2, 4]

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

export function SettingsDialog({ open, onClose }: SettingsDialogProps) {
  const styleId = useTrainerStore((s) => s.styleId)
  const countingModeId = useTrainerStore((s) => s.countingModeId)
  const cueMode = useTrainerStore((s) => s.cueMode)
  const tempoRamp = useTrainerStore((s) => s.tempoRamp)
  const mix = useTrainerStore((s) => s.mix)

  const setCountingMode = useTrainerStore((s) => s.setCountingMode)
  const setCueMode = useTrainerStore((s) => s.setCueMode)
  const setTempoRamp = useTrainerStore((s) => s.setTempoRamp)
  const setLayerLevel = useTrainerStore((s) => s.setLayerLevel)
  const toggleLayerMute = useTrainerStore((s) => s.toggleLayerMute)

  const dialogRef = useRef<HTMLDialogElement | null>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return

    // Fallback for browsers without <dialog closedby="any"> support (e.g. Safari)
    if ('closedBy' in HTMLDialogElement.prototype) return

    const isOutside = (event: PointerEvent) => {
      const rect = dialog.getBoundingClientRect()
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      )
    }

    let pressedOutside = false
    const onPointerDown = (event: PointerEvent) => {
      pressedOutside = event.target === dialog && isOutside(event)
    }
    const onPointerUp = (event: PointerEvent) => {
      if (pressedOutside && event.target === dialog && isOutside(event)) {
        dialog.close()
      }
      pressedOutside = false
    }

    dialog.addEventListener('pointerdown', onPointerDown)
    dialog.addEventListener('pointerup', onPointerUp)
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown)
      dialog.removeEventListener('pointerup', onPointerUp)
    }
  }, [])

  const style = getStyleById(styleId)
  const visibleLayers =
    cueMode === 'off' ? LAYER_META.filter((item) => item.id !== 'cue') : LAYER_META

  return (
    <dialog
      ref={dialogRef}
      className="settings-dialog"
      aria-labelledby="settings-dialog-title"
      onClose={onClose}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="settings-dialog__shell">
        <div className="settings-dialog__head">
          <h2 id="settings-dialog-title" className="settings-dialog__title">
            Settings
          </h2>
          <button
            type="button"
            className="ghost-btn"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close settings"
          >
            Done
          </button>
        </div>

        <div className="settings-dialog__body">
          <div className="control-group">
            <span className="control-group__label" id="settings-count-mode-label">
              Count display
            </span>
            <div
              className="pill-grid pill-grid--counts"
              role="group"
              aria-labelledby="settings-count-mode-label"
            >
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
            <span className="control-group__label" id="settings-cue-mode-label">
              Count cue
            </span>
            <div className="segmented-row" role="group" aria-labelledby="settings-cue-mode-label">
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

          <div className="control-group">
            <span className="control-group__label" id="settings-ramp-label">
              Tempo ramp
            </span>
            <div className="ramp-bar" role="group" aria-labelledby="settings-ramp-label">
              <HintButton
                className="pill-toggle"
                aria-pressed={tempoRamp.enabled}
                onClick={() => setTempoRamp({ enabled: !tempoRamp.enabled })}
                hintTitle={STAGE_HINTS.tempoRamp.title}
                hint={STAGE_HINTS.tempoRamp.body}
              >
                <span className="pill-toggle__dot" aria-hidden="true" />
                <span>{tempoRamp.enabled ? 'On' : 'Off'}</span>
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
          </div>

          <div className="control-group">
            <span className="control-group__label" id="settings-mixer-label">
              Layer mix
            </span>
            <div className="mixer-layers" role="group" aria-labelledby="settings-mixer-label">
              {visibleLayers.map(({ id, label, accent }) => {
                const channel = mix[id]
                const pct = Math.round(channel.level * 100)
                const hasMute = id !== 'cue'
                const isMuted = hasMute && channel.muted
                return (
                  <div
                    key={id}
                    className={
                      hasMute ? 'mixer-channel' : 'mixer-channel mixer-channel--slider-only'
                    }
                    data-muted={isMuted ? 'true' : 'false'}
                  >
                    <div className="mixer-channel__slider">
                      <RangeSlider
                        label={label}
                        value={pct}
                        min={0}
                        max={100}
                        step={1}
                        valueText={isMuted ? 'Muted' : `${pct}%`}
                        accent={accent}
                        compact
                        onChange={(val) => setLayerLevel(id, val / 100)}
                      />
                    </div>

                    {hasMute && (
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
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </dialog>
  )
}
