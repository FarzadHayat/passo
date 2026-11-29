import { useEffect, useRef } from 'react'
import { activeTelemetry, type TelemetrySource } from '../audio/activeTelemetry'
import {
  getBeatgridBarLabel,
  resolveBeatgridBarRole,
  sampleBeatgridStep,
  type BeatgridBarRole,
} from '../audio/beatgridModel'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { useTrainerStore } from '../store/useTrainerStore'
import { getStyleById } from '../styles/registry'
import type { ManualTriggerKind, SectionPhase } from '../types/music'

export interface DjBeatgridProps {
  activeLabel: string
  stepKind: 'boom' | 'chick' | 'rest'
  phase: SectionPhase
  barInPhrase: number
  phraseBars: number
  danceCountInBar: number
  stepCount: number
  modeLabel: string
  queuedTrigger: ManualTriggerKind | null
  compact?: boolean
  engine?: TelemetrySource
}

interface Palette {
  boom: string
  chick: string
  event: string
  ink: string
  muted: string
  border: string
  surface: string
}

function readPalette(el: HTMLElement): Palette {
  const styles = window.getComputedStyle(el)
  const get = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback
  return {
    boom: get('--vfd-boom', get('--boom', '#FFA133')),
    chick: get('--vfd-chick', get('--chick', '#3BE8C2')),
    event: get('--vfd-break', get('--break', '#FF5E73')),
    ink: get('--vfd-ink', get('--ink', '#E6F4EE')),
    muted: get('--vfd-muted', get('--ink-muted', '#72A89C')),
    border: get('--vfd-border', get('--border', 'rgba(114, 168, 156, 0.24)')),
    surface: get('--vfd-bg', get('--surface-2', '#0A1110')),
  }
}

function roleColor(role: BeatgridBarRole, palette: Palette): string {
  if (role === 'break') return palette.event
  if (role === 'half-time') return palette.chick
  if (role === 'drop' || role === 'build' || role === 'turn') return palette.boom
  return palette.muted
}

function drawRoundedBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
  ctx.fill()
}

export function DjBeatgrid({
  activeLabel,
  stepKind,
  phase,
  barInPhrase,
  phraseBars,
  danceCountInBar,
  stepCount,
  modeLabel,
  queuedTrigger,
  compact = false,
  engine = activeTelemetry,
}: DjBeatgridProps) {
  const styleId = useTrainerStore((s) => s.styleId)
  const isPlaying = useTrainerStore((s) => s.isPlaying)
  const phraseFrequency = useTrainerStore((s) => s.phraseFrequency)
  const theme = useTrainerStore((s) => s.theme)
  const prefersReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')

  const containerRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const container = containerRef.current
    const canvas = canvasRef.current
    if (!container || !canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const style = getStyleById(styleId)
    let palette = readPalette(container)
    let width = container.clientWidth || 640
    let height = container.clientHeight || (compact ? 112 : 156)

    const syncCanvasSize = () => {
      const nextW = Math.max(160, Math.round(container.clientWidth))
      const nextH = Math.max(96, Math.round(container.clientHeight))
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = nextW
      height = nextH
      const targetW = Math.round(nextW * dpr)
      const targetH = Math.round(nextH * dpr)
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW
        canvas.height = targetH
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      palette = readPalette(container)
    }

    syncCanvasSize()

    const drawFrame = () => {
      const t = engine.getTelemetry()
      const playing = isPlaying && t.isPlaying
      const currentPhraseBars = playing ? t.phraseBars : phraseBars
      const currentBarInPhrase = playing ? t.barInPhrase : 0
      const currentTotalBars = playing ? t.totalBars : 0
      const continuousStep = playing
        ? currentTotalBars * 16 + t.stepInBar + t.stepProgress
        : 0

      ctx.clearRect(0, 0, width, height)

      const centerY = compact ? height * 0.56 : height * 0.53
      const maxAmp = compact ? Math.min(26, height * 0.24) : Math.min(34, height * 0.24)
      const labelY = height - (compact ? 16 : 20)
      const eventBannerY = height - (compact ? 5 : 7)

      // Center baseline
      ctx.strokeStyle = palette.border
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(0, centerY)
      ctx.lineTo(width, centerY)
      ctx.stroke()

      const lookaheadCtx = {
        isPlaying: playing,
        barInPhrase: currentBarInPhrase,
        phraseBars: currentPhraseBars,
        phase: playing ? t.phase : ('groove' as const),
        activeEvent: playing ? t.activeEvent : null,
        upcomingPhraseEvent: playing ? t.upcomingPhraseEvent : null,
        queuedTrigger: t.queuedTrigger ?? queuedTrigger,
        manualRemainingBars: playing ? t.manualRemainingBars : 0,
        phraseFrequency,
      }

      if (prefersReducedMotion) {
        // Stationary single-bar beatgrid with discrete step playhead (no horizontal scrolling)
        const padX = 14
        const usableW = Math.max(120, width - padX * 2)
        const stepPitch = usableW / 16
        const role = resolveBeatgridBarRole(0, lookaheadCtx)
        const activeStep = playing ? t.stepInBar : 0

        if (role !== 'groove' && role !== 'lift') {
          ctx.save()
          ctx.fillStyle = roleColor(role, palette)
          ctx.globalAlpha = 0.12
          ctx.fillRect(0, 0, width, height)
          ctx.restore()
        }

        for (let step = 0; step < 16; step += 1) {
          const x = padX + (step + 0.5) * stepPitch
          const sample = sampleBeatgridStep(style, role, step)
          const amp = Math.max(4, sample.amplitude * maxAmp)
          const barW = Math.max(4, Math.min(10, stepPitch * 0.5))
          const isCurrent = playing && step === activeStep

          ctx.save()
          ctx.fillStyle =
            sample.tone === 'boom'
              ? palette.boom
              : sample.tone === 'chick'
                ? palette.chick
                : sample.tone === 'event'
                  ? palette.event
                  : palette.muted
          ctx.globalAlpha = isCurrent ? 1 : step < activeStep && playing ? 0.35 : 0.78
          drawRoundedBar(ctx, x - barW / 2, centerY - amp, barW, amp * 2, 3)
          ctx.restore()

          if (step % 2 === 0) {
            ctx.fillStyle = isCurrent ? palette.ink : palette.muted
            ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace'
            ctx.textAlign = 'center'
            ctx.fillText(String(step / 2 + 1), x, labelY)
            ctx.textAlign = 'left'
          }
        }

        const headX = padX + (activeStep + 0.5) * stepPitch
        ctx.strokeStyle = palette.ink
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(headX, 0)
        ctx.lineTo(headX, height)
        ctx.stroke()
        return
      }

      // Scrolling CDJ beatgrid moving right-to-left past a fixed playhead
      const playheadX = width * (compact ? 0.24 : 0.28)
      const stepsVisible = compact ? 22 : width > 560 ? 32 : 26
      const pxPerStep = Math.max(12, width / stepsVisible)

      const minStep = Math.floor(continuousStep - playheadX / pxPerStep) - 1
      const maxStep = Math.ceil(continuousStep + (width - playheadX) / pxPerStep) + 1
      const minBar = Math.floor(minStep / 16)
      const maxBar = Math.floor(maxStep / 16)

      // 1. Draw bar zones, dividers, and upcoming event banners
      for (let absBar = minBar; absBar <= maxBar; absBar += 1) {
        if (absBar < 0) continue
        const barOffset = absBar - currentTotalBars
        const role = resolveBeatgridBarRole(barOffset, lookaheadCtx)
        const x1 = playheadX + (absBar * 16 - continuousStep) * pxPerStep
        const barW = 16 * pxPerStep

        const banner = getBeatgridBarLabel(role)
        if (banner) {
          const tint = roleColor(role, palette)
          ctx.save()
          ctx.fillStyle = tint
          ctx.globalAlpha = role === 'turn' ? 0.08 : 0.16
          ctx.fillRect(x1, 0, barW, height)
          ctx.globalAlpha = 0.92
          ctx.font = '700 9.5px ui-monospace, SFMono-Regular, monospace'
          ctx.fillText(banner, x1 + 6, eventBannerY)
          ctx.restore()
        }

        // Bar divider
        ctx.save()
        ctx.strokeStyle = palette.muted
        ctx.globalAlpha = 0.32
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(x1, compact ? 26 : 30)
        ctx.lineTo(x1, height - (compact ? 18 : 22))
        ctx.stroke()

        const barNumInPhrase =
          (((currentBarInPhrase + barOffset) % currentPhraseBars) + currentPhraseBars) %
            currentPhraseBars +
          1
        ctx.globalAlpha = 0.72
        ctx.fillStyle = palette.muted
        ctx.font = '600 9.5px ui-monospace, SFMono-Regular, monospace'
        ctx.fillText(`BAR ${barNumInPhrase}`, x1 + 5, compact ? 36 : 42)
        ctx.restore()
      }

      // 2. Draw scrolling 16th-note waveform transients
      const barWidth = Math.max(4, Math.min(10, pxPerStep * 0.48))
      for (let absStep = minStep; absStep <= maxStep; absStep += 1) {
        if (absStep < 0) continue
        const x = playheadX + (absStep - continuousStep) * pxPerStep
        const absBar = Math.floor(absStep / 16)
        const stepInBar = absStep - absBar * 16
        const barOffset = absBar - currentTotalBars
        const role = resolveBeatgridBarRole(barOffset, lookaheadCtx)
        const sample = sampleBeatgridStep(style, role, stepInBar)

        const amp = Math.max(4, sample.amplitude * maxAmp)
        const past = playing && x < playheadX - 1
        const hitNearPlayhead = playing && Math.abs(x - playheadX) < pxPerStep * 0.55

        ctx.save()
        ctx.fillStyle =
          sample.tone === 'boom'
            ? palette.boom
            : sample.tone === 'chick'
              ? palette.chick
              : sample.tone === 'event'
                ? palette.event
                : palette.muted
        ctx.globalAlpha = past ? 0.3 : hitNearPlayhead ? 1 : 0.88
        drawRoundedBar(ctx, x - barWidth / 2, centerY - amp, barWidth, amp * 2, 3)
        ctx.restore()

        // Count numbers 1..8 on even 16th steps
        if (stepInBar % 2 === 0) {
          const countNum = stepInBar / 2 + 1
          ctx.save()
          ctx.fillStyle = past ? palette.muted : palette.ink
          ctx.globalAlpha = past ? 0.42 : 0.82
          ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace'
          ctx.textAlign = 'center'
          ctx.fillText(String(countNum), x, labelY)
          ctx.restore()
        }
      }

      // 3. Fixed playhead needle & diamond marker
      ctx.save()
      ctx.strokeStyle = palette.ink
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(playheadX, 0)
      ctx.lineTo(playheadX, height)
      ctx.stroke()

      ctx.fillStyle =
        lookaheadCtx.phase === 'break' || lookaheadCtx.phase === 'drop'
          ? palette.event
          : palette.boom
      ctx.beginPath()
      ctx.moveTo(playheadX, 13)
      ctx.lineTo(playheadX + 5.5, 6.5)
      ctx.lineTo(playheadX, 0)
      ctx.lineTo(playheadX - 5.5, 6.5)
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }

    let rafId = 0
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            syncCanvasSize()
            if (!isPlaying) drawFrame()
          })
        : null
    observer?.observe(container)

    if (!isPlaying) {
      drawFrame()
      return () => {
        observer?.disconnect()
      }
    }

    const loop = () => {
      drawFrame()
      rafId = window.requestAnimationFrame(loop)
    }
    rafId = window.requestAnimationFrame(loop)

    return () => {
      window.cancelAnimationFrame(rafId)
      observer?.disconnect()
    }
  }, [
    styleId,
    isPlaying,
    phraseFrequency,
    phraseBars,
    queuedTrigger,
    theme,
    compact,
    prefersReducedMotion,
    engine,
  ])

  const hudKind =
    phase === 'break' || phase === 'drop'
      ? 'break'
      : isPlaying
        ? stepKind
        : 'idle'

  return (
    <div
      ref={containerRef}
      className={compact ? 'beatgrid-screen beatgrid-screen--compact' : 'beatgrid-screen'}
      data-playing={isPlaying ? 'true' : 'false'}
      data-kind={hudKind}
    >
      <canvas ref={canvasRef} className="beatgrid-canvas" aria-hidden="true" />

      <span className="beatgrid-ring beatgrid-ring--boom" aria-hidden="true" />
      <span className="beatgrid-ring beatgrid-ring--chick" aria-hidden="true" />

      <div className="beatgrid-hud" aria-hidden="true">
        <span className="beatgrid-callout" data-kind={hudKind}>
          {activeLabel}
        </span>

        {!compact && (
          <span className="beatgrid-sub">
            {isPlaying ? `${danceCountInBar} / ${stepCount}` : modeLabel}
          </span>
        )}
      </div>

      {compact ? (
        <div className="beatgrid-mobile-meta" aria-hidden="true">
          <span>
            Bar {barInPhrase + 1}/{phraseBars}
          </span>
        </div>
      ) : (
        <div className="beatgrid-legend" aria-hidden="true">
          <span>
            <i className="beatgrid-legend__dot beatgrid-legend__dot--boom" />
            Boom
          </span>
          <span>
            <i className="beatgrid-legend__dot beatgrid-legend__dot--chick" />
            Chick
          </span>
          <span>
            <i className="beatgrid-legend__dot beatgrid-legend__dot--event" />
            Event
          </span>
        </div>
      )}
    </div>
  )
}
