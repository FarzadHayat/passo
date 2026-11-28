export interface MediaSessionMetadataInput {
  title: string
  artist: string
  album?: string
}

export interface MediaSessionHandlers {
  onPlay: () => void
  onPause: () => void
  onPreviousTrack: () => void
  onNextTrack: () => void
}

/**
 * Builds a valid mono 16-bit PCM silent WAV buffer of the requested duration.
 * A >= 1s silent audio element lets browsers surface Web Audio apps in OS lock-screen,
 * notification shade, desktop MPRIS, and Bluetooth media controls.
 */
export function createSilentWavBytes(durationSec = 2, sampleRate = 8000): Uint8Array<ArrayBuffer> {
  const numChannels = 1
  const bitsPerSample = 16
  const numSamples = Math.max(1, Math.floor(durationSec * sampleRate))
  const blockAlign = (numChannels * bitsPerSample) / 8
  const byteRate = sampleRate * blockAlign
  const dataSize = numSamples * blockAlign
  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) {
      view.setUint8(offset + i, text.charCodeAt(i))
    }
  }

  writeAscii(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeAscii(8, 'WAVE')
  writeAscii(12, 'fmt ')
  view.setUint32(16, 16, true) // PCM chunk size
  view.setUint16(20, 1, true) // PCM format
  view.setUint16(22, numChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, byteRate, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, bitsPerSample, true)
  writeAscii(36, 'data')
  view.setUint32(40, dataSize, true)

  return new Uint8Array(buffer)
}

function setSafariPlaybackAudioSession(): void {
  if (typeof navigator === 'undefined') return
  const nav = navigator as Navigator & { audioSession?: { type: string } }
  if (nav.audioSession && 'type' in nav.audioSession) {
    try {
      nav.audioSession.type = 'playback'
    } catch {
      // Ignore if unsupported or restricted
    }
  }
}

export class MediaSessionBridge {
  private audioEl: HTMLAudioElement | null = null
  private blobUrl: string | null = null
  private handlers: MediaSessionHandlers | null = null
  private handlersBound = false
  private internalPause = false
  private active = false

  setHandlers(handlers: MediaSessionHandlers): void {
    this.handlers = handlers
    this.bindMediaSessionHandlers()
  }

  activate(meta: MediaSessionMetadataInput): void {
    this.active = true
    setSafariPlaybackAudioSession()
    this.bindMediaSessionHandlers()
    this.updateMetadata(meta)
    this.setPlaybackState('playing')
    this.startKeepAliveAudio()
  }

  deactivate(meta: MediaSessionMetadataInput): void {
    this.active = false
    this.updateMetadata(meta)
    this.setPlaybackState('paused')
    this.pauseKeepAliveAudio()
  }

  updateMetadata(meta: MediaSessionMetadataInput): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    if (typeof MediaMetadata === 'undefined') return

    const origin = typeof window !== 'undefined' ? window.location.origin : ''
    const artwork: MediaImage[] = origin
      ? [
          { src: `${origin}/icon-192.png`, sizes: '192x192', type: 'image/png' },
          { src: `${origin}/icon-512.png`, sizes: '512x512', type: 'image/png' },
        ]
      : []

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: meta.title,
        artist: meta.artist,
        album: meta.album ?? 'Passo',
        artwork,
      })
    } catch {
      // Ignore environments with partial MediaSession implementations
    }
  }

  dispose(): void {
    this.active = false
    this.pauseKeepAliveAudio()
    if (this.blobUrl && typeof URL !== 'undefined') {
      URL.revokeObjectURL(this.blobUrl)
      this.blobUrl = null
    }
    this.audioEl = null
    this.setPlaybackState('none')
  }

  private setPlaybackState(state: MediaSessionPlaybackState): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    try {
      navigator.mediaSession.playbackState = state
    } catch {
      // Ignore unsupported environments
    }
  }

  private bindMediaSessionHandlers(): void {
    if (this.handlersBound) return
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    const ms = navigator.mediaSession
    if (typeof ms.setActionHandler !== 'function') return

    const safeBind = (action: MediaSessionAction, fn: () => void) => {
      try {
        ms.setActionHandler(action, fn)
      } catch {
        // Some browsers do not support every action type
      }
    }

    safeBind('play', () => this.handlers?.onPlay())
    safeBind('pause', () => this.handlers?.onPause())
    safeBind('stop', () => this.handlers?.onPause())
    safeBind('previoustrack', () => this.handlers?.onPreviousTrack())
    safeBind('nexttrack', () => this.handlers?.onNextTrack())

    this.handlersBound = true
  }

  private ensureAudioElement(): HTMLAudioElement | null {
    if (typeof document === 'undefined' || typeof URL === 'undefined') return null
    if (this.audioEl) return this.audioEl

    const wav = createSilentWavBytes(2, 8000)
    const blob = new Blob([wav], { type: 'audio/wav' })
    this.blobUrl = URL.createObjectURL(blob)

    const audio = document.createElement('audio')
    audio.src = this.blobUrl
    audio.loop = true
    audio.preload = 'auto'
    audio.setAttribute('playsinline', '')
    audio.volume = 1

    audio.addEventListener('pause', () => {
      if (this.internalPause) {
        this.internalPause = false
        return
      }
      // If the OS or another audio app paused our session, mirror it in the groove engine
      if (this.active) {
        this.active = false
        this.setPlaybackState('paused')
        this.handlers?.onPause()
      }
    })

    this.audioEl = audio
    return audio
  }

  private startKeepAliveAudio(): void {
    const audio = this.ensureAudioElement()
    if (!audio) return
    this.internalPause = false
    const playPromise = audio.play()
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Ignore autoplay rejection; Web Audio still runs cleanly
      })
    }
  }

  private pauseKeepAliveAudio(): void {
    if (!this.audioEl || this.audioEl.paused) return
    this.internalPause = true
    this.audioEl.pause()
  }
}

export const mediaSessionBridge = new MediaSessionBridge()
