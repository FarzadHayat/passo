import { useEffect, useState } from 'react'
import { useLibraryStore } from '../library/useLibraryStore'
import { useTrainerStore } from '../store/useTrainerStore'

/** Breathing room between a control and the edge of its cut-out, wide enough for the ring. */
const HOLE_PAD = 8
/** Gap between a control and its ring. */
const RING_GAP = 4
/** Corner for controls that are square on the outside but rounded inside (like the filter rows). */
const MIN_RADIUS = 6

interface Hole {
  x: number
  y: number
  w: number
  h: number
  /** The control's own corner radius, so the cut-out and ring follow its shape. */
  r: number
}

/** Cut-outs for every visible element matching the selector, refreshed as the layout moves. */
function useHoles(selector: string | null): Hole[] {
  const [holes, setHoles] = useState<Hole[]>([])

  useEffect(() => {
    if (!selector) {
      setHoles([])
      return
    }
    let raf = 0
    let last = ''
    const measure = () => {
      const next: Hole[] = []
      for (const el of document.querySelectorAll(selector)) {
        const rect = el.getBoundingClientRect()
        if (rect.width === 0 || rect.height === 0) continue
        const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0
        next.push({
          x: Math.round(rect.left),
          y: Math.round(rect.top),
          w: Math.round(rect.width),
          h: Math.round(rect.height),
          r: Math.min(Math.max(radius, MIN_RADIUS), rect.height / 2),
        })
      }
      const key = JSON.stringify(next)
      if (key !== last) {
        last = key
        setHoles(next)
      }
      raf = requestAnimationFrame(measure)
    }
    measure()
    return () => cancelAnimationFrame(raf)
  }, [selector])

  return holes
}

/** A hole's rectangle grown by `by` on every side. Corners grow by half as much, to stay crisp. */
function grow(h: Hole, by: number) {
  return { x: h.x - by, y: h.y - by, width: h.w + by * 2, height: h.h + by * 2, rx: h.r + by / 2 }
}

/**
 * Dims the page around the controls a step is about and rings the ones to use.
 * It never blocks clicks.
 */
function Spotlight({ rings, holes }: { rings: Hole[]; holes: Hole[] }) {
  const cutouts = [...rings, ...holes]
  if (cutouts.length === 0) return null
  return (
    <svg className="tour-dim" aria-hidden="true">
      <defs>
        <mask id="tour-dim-mask">
          <rect width="100%" height="100%" fill="white" />
          {cutouts.map((h, i) => (
            <rect key={i} {...grow(h, HOLE_PAD)} fill="black" />
          ))}
        </mask>
      </defs>
      <rect className="tour-dim__shade" width="100%" height="100%" mask="url(#tour-dim-mask)" />
      {rings.map((h, i) => (
        <rect key={i} className="tour-ring" {...grow(h, RING_GAP)} />
      ))}
    </svg>
  )
}

type TourId = 'groove' | 'music'

interface TourStep {
  /** Matches `data-tour-target` on the control the step teaches. */
  target: string
  title: string
  text: string
  /** What to do, shown as the call to action. Steps without one just explain. */
  action?: string
  /** Keep the beat display bright too, for steps you do while the music plays. */
  showBeat?: boolean
  /** Finish when the library has songs, not on the first click (adding songs takes a few). */
  waitForSongs?: boolean
}

interface TourDefinition {
  seenKey: string
  steps: readonly TourStep[]
  /** Controls the finish card points at. */
  doneTargets: readonly string[]
}

const TOURS: Record<TourId, TourDefinition> = {
  groove: {
    // Kept from the first version of the tour so earlier visitors aren't shown it again.
    seenKey: 'passo:guide-seen',
    doneTargets: ['sound', 'help'],
    steps: [
      {
        target: 'sound',
        title: 'Choose what you dance to',
        text: 'Groove plays built-in beats. My Music plays your own songs, with the beat found for you. We’ll use Groove for now.',
      },
      {
        target: 'styles',
        title: 'Pick a style',
        text: 'Each style is a different Zouk or Lambada feel. Slow and smooth on the left, quick and bouncy on the right.',
        action: 'Tap any style.',
      },
      {
        target: 'play',
        showBeat: true,
        title: 'Start the music',
        text: 'The beat scrolls across the screen. Orange marks the 1 and the 5, where your basic step lands.',
        action: 'Press Play.',
      },
      {
        target: 'tempo',
        showBeat: true,
        title: 'Set your speed',
        text: 'Too fast? Slow it down until the step feels easy. Tap sets the speed to your own taps.',
        action: 'Try −1, +1, the slider, or Tap.',
      },
      {
        target: 'phrasing',
        showBeat: true,
        title: 'Practice phrasing',
        text: 'Music comes in phrases. Phrasing adds a break every 16 or 32 counts so you learn to feel where one ends. Surprise mixes it up. Off keeps a steady beat.',
        action: 'Pick an option.',
      },
      {
        target: 'ramp',
        showBeat: true,
        title: 'Ramp (optional)',
        text: 'Ramp speeds up a little every phrase to build stamina. It stays off unless you turn it on.',
      },
    ],
  },
  music: {
    seenKey: 'passo:music-guide-seen',
    doneTargets: ['help'],
    steps: [
      {
        target: 'library',
        title: 'Add your songs',
        text: 'Pick song files or a whole folder. Passo finds the beat in each one, and your songs stay on your device.',
        action: 'Tap Add music.',
        waitForSongs: true,
      },
      {
        target: 'filters',
        title: 'Choose what plays',
        text: 'These filters pick which of your songs play. Any plays them all.',
        action: 'Pick a filter.',
      },
      {
        target: 'play',
        showBeat: true,
        title: 'Start the music',
        text: 'Songs play one after another and blend on the beat. The display counts along so you can find the 1.',
        action: 'Press Play.',
      },
      {
        target: 'tempo',
        showBeat: true,
        title: 'Set your speed',
        text: 'Speed slows a song down without changing its pitch. Next skips to another song.',
        action: 'Try −1, +1, the slider, or Next.',
      },
    ],
  },
}

function hasSeen(tour: TourId): boolean {
  try {
    return window.localStorage.getItem(TOURS[tour].seenKey) === '1'
  } catch {
    return false
  }
}

function markSeen(tour: TourId): void {
  try {
    window.localStorage.setItem(TOURS[tour].seenKey, '1')
  } catch {
    // Storage may be unavailable in private browsing; the tour just shows again next visit.
  }
}

/** Groove tour start point: on Groove, with Ramp off, so every step matches what the dancer sees. */
function prepareGrooveTour(): void {
  const store = useTrainerStore.getState()
  if (store.source !== 'groove') store.setSource('groove')
  if (store.tempoRamp.enabled) store.setTempoRamp({ enabled: false })
}

/**
 * Help button plus tours that walk through each control by having the dancer use it.
 * The Groove tour starts on a first visit; the My Music tour the first time someone opens My Music.
 */
export function GuideDialog() {
  const source = useTrainerStore((s) => s.source)
  const trackCount = useLibraryStore((s) => s.tracks.length)
  const [tour, setTour] = useState<TourId | null>(() =>
    useTrainerStore.getState().source === 'groove' && !hasSeen('groove') ? 'groove' : null,
  )
  const [steps, setSteps] = useState<readonly TourStep[]>(() => TOURS.groove.steps)
  const [index, setIndex] = useState(0)
  const [cheer, setCheer] = useState(false)

  const open = tour !== null
  const isDone = open && index === steps.length
  const step = open && !isDone ? steps[index] : undefined
  const targets = !tour ? [] : isDone ? TOURS[tour].doneTargets : step ? [step.target] : []
  const targetSelector = targets.map((t) => `[data-tour-target="${t}"]`).join(', ') || null

  const targetHoles = useHoles(targetSelector)
  const beatHoles = useHoles(step?.showBeat ? '.beatgrid-screen' : null)
  // Sit the card on the opposite half of the screen from the control, so it never covers it.
  const lowest = Math.max(0, ...targetHoles.map((h) => h.y + h.h / 2))
  const place = targetHoles.length > 0 && lowest > window.innerHeight / 2 ? 'top' : 'bottom'

  const begin = (next: TourId) => {
    if (next === 'groove') prepareGrooveTour()
    // Someone who already has songs doesn't need the add-songs step, or a count that starts at 2.
    const hasSongs = useLibraryStore.getState().tracks.length > 0
    setSteps(TOURS[next].steps.filter((s) => !(s.waitForSongs && hasSongs)))
    setCheer(false)
    setIndex(0)
    setTour(next)
  }
  const finish = () => setTour(null)
  const next = () => {
    setCheer(false)
    setIndex((i) => i + 1)
  }

  useEffect(() => {
    if (!tour) return
    markSeen(tour)
    if (tour === 'groove') prepareGrooveTour()
  }, [tour])

  // First time on My Music: show its tour.
  useEffect(() => {
    if (source === 'music' && tour === null && !hasSeen('music')) begin('music')
    // `begin` only uses state setters.
  }, [source, tour])

  // Escape skips the tour from anywhere, except while another window (like My Music) is open.
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return
      setTour(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  // The add-songs step finishes once songs are in, with the same cheer as the other steps.
  useEffect(() => {
    if (!step?.waitForSongs || trackCount === 0) return
    setCheer(true)
    const timer = window.setTimeout(next, 650)
    return () => window.clearTimeout(timer)
  }, [step, trackCount])

  // Move on once the dancer uses the highlighted control.
  useEffect(() => {
    if (!step?.action || step.waitForSongs) return
    let timer = 0
    const onUse = (event: Event) => {
      const el = event.target instanceof Element ? event.target : null
      if (!el?.closest(`[data-tour-target="${step.target}"]`) || timer) return
      setCheer(true)
      timer = window.setTimeout(next, 650)
    }
    document.addEventListener('click', onUse, true)
    document.addEventListener('input', onUse, true)
    return () => {
      document.removeEventListener('click', onUse, true)
      document.removeEventListener('input', onUse, true)
      window.clearTimeout(timer)
    }
    // `next` only uses state setters, so the step alone decides when to re-listen.
  }, [step])

  return (
    <>
      <button
        type="button"
        className="header-btn"
        data-tour-target="help"
        onClick={() => begin(source === 'music' ? 'music' : 'groove')}
        aria-label="How to use Passo"
        aria-expanded={open}
      >
        <svg className="header-btn__icon" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9.25" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.25c-.75.36-1.2.9-1.2 1.75v.35"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="12" cy="16.9" r="1.1" fill="currentColor" />
        </svg>
      </button>

      {open && <Spotlight rings={targetHoles} holes={beatHoles} />}

      {open && (
        <section
          className="tour-card"
          data-place={place}
          aria-labelledby="tour-title"
        >
          <p className="sr-only" aria-live="polite">
            {isDone
              ? 'Tour finished.'
              : step && `Step ${index + 1} of ${steps.length}: ${step.title}. ${step.action ?? ''}`}
          </p>
          <div className="tour-card__head">
            <span className="tour-card__step">
              {isDone ? 'Ready' : `${index + 1} of ${steps.length}`}
            </span>
            <button
              type="button"
              className="tour-card__close"
              onClick={finish}
              aria-label={isDone ? 'Close tour' : 'Skip tour'}
            >
              <svg className="header-btn__icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6L18 18M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </button>
          </div>

          {step && (
            <>
              <h2 id="tour-title" className="tour-card__title">
                {step.title}
              </h2>
              <p className="tour-card__text">{step.text}</p>
              <div className="tour-card__actions">
                {step.action && (
                  <p className="tour-card__do">
                    {cheer ? 'Nice!' : step.action}
                  </p>
                )}
                <button
                  type="button"
                  className={step.action ? 'tour-card__skip' : 'header-btn tour-card__primary'}
                  onClick={next}
                >
                  Next
                </button>
              </div>
            </>
          )}

          {isDone && tour === 'groove' && (
            <>
              <h2 id="tour-title" className="tour-card__title">
                You’re ready to dance
              </h2>
              <p className="tour-card__text">
                Want your own songs? Switch to My Music up here and add them. They stay on your device.
                The ? button replays this tour.
              </p>
              <div className="tour-card__actions">
                <button type="button" className="header-btn" onClick={finish}>
                  Keep grooving
                </button>
                <button
                  type="button"
                  className="header-btn tour-card__primary"
                  onClick={() => {
                    finish()
                    useTrainerStore.getState().setSource('music')
                  }}
                >
                  Try My Music
                </button>
              </div>
            </>
          )}

          {isDone && tour === 'music' && (
            <>
              <h2 id="tour-title" className="tour-card__title">
                Your music is ready
              </h2>
              <p className="tour-card__text">
                Pick a filter, press Play, and dance. The ? button replays this tour.
              </p>
              <div className="tour-card__actions">
                <button type="button" className="header-btn tour-card__primary" onClick={finish}>
                  Start dancing
                </button>
              </div>
            </>
          )}
        </section>
      )}
    </>
  )
}
