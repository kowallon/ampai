import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import { formatTime } from '../player/time'
import type { PlayerCommands } from '../player/useYouTubePlayer'
import { TextField } from './Field'
import type { TimeTexts } from './halfTimes'
import { parseOptionalTime } from './matchFields'

type TimeFieldsProps = {
  texts: TimeTexts
  /** A half may have no start yet, but a break always has one. */
  startRequired?: boolean
  /** Null until the video is ready; times can still be typed then. */
  player: PlayerCommands | null
  onTexts: (changes: Partial<TimeTexts>) => void
}

/** The start and end of a half or a break: typed, or taken from the video with a button. */
export function TimeFields({ texts, startRequired = false, player, onTexts }: TimeFieldsProps) {
  const renderTime = (edge: keyof TimeTexts, label: string, buttonLabel: string) => {
    const parsed = parseOptionalTime(texts[edge])
    const isMissing = edge === 'start' && startRequired && texts.start.trim() === ''
    const error = isMissing ? 'Wpisz czas początku.' : 'error' in parsed ? parsed.error : null
    return (
      <div className="link-row">
        <TextField
          label={label}
          placeholder="16:41"
          text={texts[edge]}
          error={error}
          onText={(text) => onTexts({ [edge]: text })}
        />
        <button
          type="button"
          disabled={!player}
          onClick={(event) => {
            const seconds = player?.getTime() ?? null
            if (seconds !== null) onTexts({ [edge]: formatTime(seconds) })
            releaseFocusAfterMouseClick(event)
          }}
        >
          {buttonLabel}
        </button>
      </div>
    )
  }

  return (
    <>
      {renderTime('start', 'Początek na nagraniu', 'Ustaw początek')}
      {renderTime('end', 'Koniec na nagraniu', 'Ustaw koniec')}
    </>
  )
}
