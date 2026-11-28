import { useEffect, useState } from 'react'
import { ControlsDeck } from './components/ControlsDeck'
import { MobileSimpleDeck } from './components/MobileSimpleDeck'
import { PhraseStage } from './components/PhraseStage'
import { SettingsDialog } from './components/SettingsDialog'
import { StylePicker } from './components/StylePicker'
import { useMediaQuery } from './hooks/useMediaQuery'
import { useTrainerStore } from './store/useTrainerStore'

export default function App() {
  const theme = useTrainerStore((s) => s.theme)
  const announcement = useTrainerStore((s) => s.announcement)
  const tempoRampEnabled = useTrainerStore((s) => s.tempoRamp.enabled)
  const toggleTheme = useTrainerStore((s) => s.toggleTheme)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const isMobileViewport = useMediaQuery('(max-width: 47.999rem)')

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return

      const target = event.target instanceof HTMLElement ? event.target : null
      const isFormInput = target?.matches('input, textarea, select, [contenteditable="true"]') ?? false
      const isInteractiveButton = target?.matches('button, [role="button"], a') ?? false

      if (isFormInput) return

      const store = useTrainerStore.getState()

      if (event.code === 'Space') {
        if (isInteractiveButton) return
        event.preventDefault()
        void store.togglePlay()
        return
      }

      if (event.key === 'ArrowUp') {
        event.preventDefault()
        store.nudgeBpm(1)
        return
      }

      if (event.key === 'ArrowDown') {
        event.preventDefault()
        store.nudgeBpm(-1)
        return
      }

      if (event.key.toLowerCase() === 't') {
        event.preventDefault()
        store.tapTempo()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  return (
    <div className="app-shell" data-mobile-deck={isMobileViewport ? 'true' : 'false'}>
      <a className="skip-link" href="#controls">
        Skip to controls
      </a>

      <header className="studio-header">
        <div className="brand">
          <svg className="brand__mark" viewBox="0 0 64 64" fill="none" aria-hidden="true">
            <rect x="6" y="10" width="9" height="44" rx="4.5" fill="var(--boom)" />
            <rect x="20" y="26" width="8" height="12" rx="4" fill="var(--ink)" opacity="0.34" />
            <rect x="33" y="18" width="8.5" height="28" rx="4.25" fill="var(--ink)" />
            <rect x="47" y="22" width="8.5" height="20" rx="4.25" fill="var(--ink)" opacity="0.8" />
          </svg>
          <h1 className="brand__name">Passo</h1>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="header-btn header-btn--settings"
            data-active={tempoRampEnabled ? 'true' : 'false'}
            onClick={() => setSettingsOpen(true)}
            aria-label="Open settings"
            aria-haspopup="dialog"
            aria-expanded={settingsOpen}
          >
            <svg className="header-btn__icon" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M4 6h16M4 12h16M4 18h16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <circle cx="9" cy="6" r="2.1" fill="var(--bg)" stroke="currentColor" strokeWidth="1.8" />
              <circle cx="15.5" cy="12" r="2.1" fill="var(--bg)" stroke="currentColor" strokeWidth="1.8" />
              <circle cx="10.5" cy="18" r="2.1" fill="var(--bg)" stroke="currentColor" strokeWidth="1.8" />
            </svg>
            <span className="header-btn__label">Settings</span>
            {tempoRampEnabled && <span className="header-btn__dot" aria-hidden="true" />}
          </button>

          <button
            type="button"
            className="header-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {theme === 'dark' ? (
              <svg className="header-btn__icon" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <path
                  d="M12 2.75V5.25M12 18.75V21.25M4.75 12H2.75M21.25 12H19.25M6.34 6.34L4.58 4.58M19.42 19.42L17.66 17.66M17.66 6.34L19.42 4.58M4.58 19.42L6.34 17.66"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg className="header-btn__icon" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>
        </div>
      </header>

      <main className="studio-main">
        {isMobileViewport ? (
          <MobileSimpleDeck />
        ) : (
          <>
            <PhraseStage />

            <div id="controls" className="console-grid">
              <div className="console-col console-col--primary">
                <StylePicker />
                <ControlsDeck />
              </div>
            </div>
          </>
        )}
      </main>

      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
    </div>
  )
}
