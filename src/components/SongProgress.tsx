import { useEffect, useState } from 'react'
import { musicPlayer, type SongProgress as Progress } from '../library/MusicPlayer'
import { useTrainerStore } from '../store/useTrainerStore'

function clock(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Thin bar under the song title: elapsed time, and a countdown to the next blend. */
export function SongProgress() {
  const nowPlaying = useTrainerStore((s) => s.nowPlaying)
  const isPlaying = useTrainerStore((s) => s.isPlaying)
  const [progress, setProgress] = useState<Progress | null>(() => musicPlayer.getProgress())

  useEffect(() => {
    setProgress(musicPlayer.getProgress())
    if (!isPlaying) return
    const timer = window.setInterval(() => setProgress(musicPlayer.getProgress()), 250)
    return () => window.clearInterval(timer)
  }, [isPlaying, nowPlaying])

  if (!nowPlaying || !progress || progress.durationSec <= 0) return null

  const pct = (sec: number) => `${Math.min(100, Math.max(0, (sec / progress.durationSec) * 100))}%`
  const next = progress.blending ? 'Blending' : `Next in ${clock(progress.untilMixSec)}`

  return (
    <div className="song-progress">
      <span className="song-progress__time">{clock(progress.elapsedSec)}</span>
      <div
        className="song-progress__bar"
        role="progressbar"
        aria-label="Song progress"
        aria-valuemin={0}
        aria-valuemax={Math.round(progress.durationSec)}
        aria-valuenow={Math.round(progress.elapsedSec)}
        aria-valuetext={`${clock(progress.elapsedSec)} of ${clock(progress.durationSec)}`}
      >
        <span className="song-progress__fill" style={{ inlineSize: pct(progress.elapsedSec) }} />
        <span className="song-progress__mix" style={{ insetInlineStart: pct(progress.mixAtSec) }} />
      </div>
      <span className="song-progress__time">{next}</span>
    </div>
  )
}
