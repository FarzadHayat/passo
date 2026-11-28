import './landing.css'
import { startLaser } from './laser'

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const actions = document.getElementById('actions')!
const openApp = document.getElementById('open-app') as HTMLAnchorElement
const install = document.getElementById('install') as HTMLButtonElement
const note = document.getElementById('install-note')!
const help = document.getElementById('install-help') as HTMLDialogElement
const steps = document.getElementById('install-steps')!

startLaser(document.getElementById('laser') as HTMLCanvasElement, document.getElementById('device')!)

const isMobile = matchMedia('(pointer: coarse)').matches && matchMedia('(max-width: 1024px)').matches
const isIOS =
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

let deferredPrompt: BeforeInstallPromptEvent | null = null

// On phones installing is the main path, so Install leads and Open Passo steps back.
function setPrimary(primary: HTMLElement, secondary: HTMLElement) {
  primary.classList.replace('btn-secondary', 'btn-primary')
  secondary.classList.replace('btn-primary', 'btn-secondary')
  actions.replaceChildren(primary, secondary)
}

if (isMobile) {
  install.hidden = false
  openApp.textContent = 'Try it in the browser'
  setPrimary(install, openApp)
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  deferredPrompt = event as BeforeInstallPromptEvent
  install.hidden = false
})

window.addEventListener('appinstalled', () => {
  deferredPrompt = null
  install.hidden = true
  openApp.textContent = 'Open Passo'
  setPrimary(openApp, install)
  note.textContent = 'Passo is installed. Open it from your home screen or app list.'
})

function showSteps(items: string[]) {
  steps.replaceChildren(
    ...items.map((text) => {
      const li = document.createElement('li')
      li.textContent = text
      return li
    }),
  )
  help.showModal()
}

install.addEventListener('click', async () => {
  if (deferredPrompt) {
    const prompt = deferredPrompt
    deferredPrompt = null
    await prompt.prompt()
    const { outcome } = await prompt.userChoice
    if (outcome === 'dismissed') {
      note.textContent = 'No problem. You can still use Passo right here in the browser.'
    }
    return
  }

  if (isIOS) {
    showSteps([
      'Tap the Share button in Safari.',
      'Scroll down and tap "Add to Home Screen".',
      'Tap "Add", then open Passo from your home screen.',
    ])
  } else {
    showSteps([
      'Open your browser menu (usually ⋮ in a corner).',
      'Tap "Install app" or "Add to Home screen".',
      'Open Passo from your home screen.',
    ])
  }
})

// Clicking the backdrop closes the help, like Escape does.
help.addEventListener('click', (event) => {
  if (event.target === help) help.close()
})
