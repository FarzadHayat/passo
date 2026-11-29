import { useTrainerStore, type SoundSource } from '../store/useTrainerStore'

const OPTIONS: readonly { value: SoundSource; label: string }[] = [
  { value: 'groove', label: 'Groove' },
  { value: 'music', label: 'My Music' },
]

export function SourceSwitch() {
  const source = useTrainerStore((s) => s.source)
  const setSource = useTrainerStore((s) => s.setSource)

  return (
    <div className="source-switch" data-tour-target="sound" role="group" aria-label="Sound">
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          className="seg-btn"
          aria-pressed={source === option.value}
          onClick={() => setSource(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
