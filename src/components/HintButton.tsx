import {
  useEffect,
  useId,
  useRef,
  type ButtonHTMLAttributes,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'

const HOLD_MS = 380
const MOVE_CANCEL_PX = 10

let activeHoldPopover: HTMLElement | null = null
let cleanupOutsideListeners: (() => void) | null = null

function hideHoldPopover() {
  if (cleanupOutsideListeners) {
    cleanupOutsideListeners()
    cleanupOutsideListeners = null
  }
  if (activeHoldPopover) {
    try {
      activeHoldPopover.hidePopover()
    } catch {
      // Ignore if already closed or unsupported
    }
    activeHoldPopover = null
  }
}

function showHoldPopover(popoverEl: HTMLElement, sourceEl: HTMLElement) {
  if (activeHoldPopover && activeHoldPopover !== popoverEl) {
    hideHoldPopover()
  }

  // Close any other open hint popovers so Safari's manual fallback never stacks
  for (const openEl of document.querySelectorAll<HTMLElement>('.hint-popover:popover-open')) {
    if (openEl !== popoverEl) {
      try {
        openEl.hidePopover()
      } catch {
        // Ignore
      }
    }
  }

  try {
    const showFn = popoverEl.showPopover as ((opts?: { source?: HTMLElement }) => void) | undefined
    if (showFn) {
      try {
        showFn.call(popoverEl, { source: sourceEl })
      } catch {
        showFn.call(popoverEl)
      }
    }
  } catch {
    return
  }

  activeHoldPopover = popoverEl

  const onOutsidePointerDown = (event: Event) => {
    const target = event.target instanceof Node ? event.target : null
    if (target && (popoverEl.contains(target) || sourceEl.contains(target))) return
    hideHoldPopover()
  }

  const onEscape = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      hideHoldPopover()
    }
  }

  window.setTimeout(() => {
    document.addEventListener('pointerdown', onOutsidePointerDown, true)
    document.addEventListener('keydown', onEscape, true)
  }, 0)

  cleanupOutsideListeners = () => {
    document.removeEventListener('pointerdown', onOutsidePointerDown, true)
    document.removeEventListener('keydown', onEscape, true)
  }
}

export interface HintButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  hintTitle?: string
  hint: string
  children: ReactNode
}

export function HintButton({
  hintTitle,
  hint,
  children,
  onClick,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onPointerMove,
  onContextMenu,
  'aria-describedby': ariaDescribedBy,
  ...rest
}: HintButtonProps) {
  const rawId = useId()
  const hintId = `hint-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const timerRef = useRef<number | null>(null)
  const startPosRef = useRef<{ x: number; y: number } | null>(null)
  const didHoldRef = useRef(false)

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
    startPosRef.current = null
  }

  useEffect(() => {
    return () => {
      clearTimer()
      if (activeHoldPopover === popoverRef.current) {
        hideHoldPopover()
      }
    }
  }, [])

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    onPointerDown?.(event)
    if (event.pointerType === 'mouse' && event.button !== 0) return

    clearTimer()
    didHoldRef.current = false
    startPosRef.current = { x: event.clientX, y: event.clientY }

    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      didHoldRef.current = true
      if (popoverRef.current && buttonRef.current) {
        showHoldPopover(popoverRef.current, buttonRef.current)
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(10)
        }
      }
    }, HOLD_MS)
  }

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    onPointerMove?.(event)
    if (!startPosRef.current) return
    const dx = event.clientX - startPosRef.current.x
    const dy = event.clientY - startPosRef.current.y
    if (dx * dx + dy * dy > MOVE_CANCEL_PX * MOVE_CANCEL_PX) {
      clearTimer()
    }
  }

  const handlePointerUp = (event: PointerEvent<HTMLButtonElement>) => {
    clearTimer()
    onPointerUp?.(event)
  }

  const handlePointerCancel = (event: PointerEvent<HTMLButtonElement>) => {
    clearTimer()
    onPointerCancel?.(event)
  }

  const handleContextMenu = (event: MouseEvent<HTMLButtonElement>) => {
    onContextMenu?.(event)
    if (didHoldRef.current || timerRef.current !== null) {
      event.preventDefault()
    }
  }

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (didHoldRef.current) {
      didHoldRef.current = false
      event.preventDefault()
      event.stopPropagation()
      return
    }
    if (activeHoldPopover === popoverRef.current) {
      hideHoldPopover()
    }
    onClick?.(event)
  }

  const describedBy = ariaDescribedBy ? `${ariaDescribedBy} ${hintId}` : hintId

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        {...rest}
        {...({ interestfor: hintId } as Record<string, string>)}
        aria-describedby={describedBy}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onContextMenu={handleContextMenu}
        onClick={handleClick}
      >
        {children}
      </button>
      <div
        ref={popoverRef}
        id={hintId}
        role="tooltip"
        className="hint-popover"
        {...({ popover: 'hint' } as Record<string, string>)}
      >
        {hintTitle && <strong className="hint-popover__title">{hintTitle}</strong>}
        <span className="hint-popover__body">{hint}</span>
      </div>
    </>
  )
}
