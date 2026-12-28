import { useEffect, useRef, useState, type SubmitEvent } from 'react'
import { releaseFocus, releaseFocusAfterMouseClick } from './releaseFocus'
import { formatTime, parseTime } from './time'
import { useKeyboardAfterVideoClick } from './useKeyboardAfterVideoClick'
import { SEEK_STEP_SECONDS, usePlayerShortcuts } from './usePlayerShortcuts'
import { useYouTubePlayer, type PlayerCommands, type PlayerErrorKind } from './useYouTubePlayer'
import type { VideoLink } from './youtubeLink'

const RATES = [0.25, 0.5, 1, 1.5, 2]

const ERROR_MESSAGES: Record<PlayerErrorKind, string> = {
  'not-found': 'Tego filmu nie ma na YouTube: został usunięty albo jest prywatny.',
  // YouTube often reports a missing video with the same code, so the message covers both.
  'embedding-blocked':
    'Tego filmu nie można tu odtworzyć: jest usunięty lub prywatny albo właściciel nie zezwala na odtwarzanie poza YouTube. Sprawdź, czy link działa na YouTube.',
  'no-connection':
    'Brak połączenia z YouTube. Sprawdź internet i blokady w przeglądarce, a potem otwórz nagranie ponownie.',
  playback: 'YouTube nie może odtworzyć tego filmu. Otwórz nagranie ponownie albo użyj innego linku.',
}

type VideoPlayerProps = {
  link: VideoLink
  /** Text shown next to the time, for a full second of the recording. */
  describeTime: (seconds: number) => string
  /** Called with every new full second of the recording. Must be stable. */
  onSecond: (seconds: number) => void
  /** Lets other parts of the screen use the video; null when it is not ready. Must be stable. */
  onCommands: (commands: PlayerCommands | null) => void
  /** Added to the description of the shortcuts. */
  hint?: string
}

export function VideoPlayer({
  link,
  describeTime,
  onSecond,
  onCommands,
  hint,
}: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const { status, isPlaying, rate, time, duration, commands } = useYouTubePlayer(containerRef, link)
  const isReady = status === 'ready'
  const second = Math.floor(time)
  usePlayerShortcuts(commands, isReady)
  useKeyboardAfterVideoClick(containerRef)

  useEffect(() => onSecond(second), [second, onSecond])

  useEffect(() => {
    if (!isReady) return
    onCommands(commands)
    return () => onCommands(null)
  }, [commands, isReady, onCommands])

  return (
    <section aria-label="Nagranie">
      <div className="video" ref={containerRef} />

      {status === 'loading' && <p role="status">Ładowanie nagrania…</p>}
      {status !== 'loading' && status !== 'ready' && (
        <p className="error" role="alert">
          {ERROR_MESSAGES[status]}
        </p>
      )}

      <div className="controls" onClick={releaseFocusAfterMouseClick}>
        <button type="button" disabled={!isReady} onClick={() => commands.seekBy(-SEEK_STEP_SECONDS)}>
          −{SEEK_STEP_SECONDS} s
        </button>
        <button type="button" disabled={!isReady} onClick={commands.togglePlay}>
          {isPlaying ? 'Pauza' : 'Odtwórz'}
        </button>
        <button type="button" disabled={!isReady} onClick={() => commands.seekBy(SEEK_STEP_SECONDS)}>
          +{SEEK_STEP_SECONDS} s
        </button>
        <span className="time">
          {formatTime(time)}
          {duration > 0 && ` / ${formatTime(duration)}`}
        </span>
        <span className="match-minute">{describeTime(second)}</span>
        <div className="toggles" role="group" aria-label="Tempo">
          {RATES.map((value) => (
            <button
              key={value}
              type="button"
              disabled={!isReady}
              aria-pressed={rate === value}
              onClick={() => commands.setRate(value)}
            >
              {String(value).replace('.', ',')}×
            </button>
          ))}
        </div>
      </div>

      <GoToTime duration={duration} disabled={!isReady} onGoTo={commands.seekTo} />
      <p className="hint">
        Spacja: odtwórz lub zatrzymaj. Strzałki w lewo i w prawo: przewiń o {SEEK_STEP_SECONDS} s.
        {hint && ` ${hint}`}
      </p>
    </section>
  )
}

type GoToTimeProps = {
  duration: number
  disabled: boolean
  onGoTo: (seconds: number) => void
}

function GoToTime({ duration, disabled, onGoTo }: GoToTimeProps) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const seconds = parseTime(text)
    if (seconds === null) {
      setError('Wpisz czas w postaci 16:41 albo 1:05:30.')
      return
    }
    if (duration > 0 && seconds > duration) {
      setError(`Nagranie trwa ${formatTime(duration)}.`)
      return
    }
    setError('')
    onGoTo(seconds)
    releaseFocus()
  }

  return (
    <form onSubmit={handleSubmit}>
      <label>
        Przejdź do czasu{' '}
        <input
          className="time-input"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="16:41"
          autoComplete="off"
          disabled={disabled}
        />
      </label>{' '}
      <button disabled={disabled}>Przejdź</button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}
