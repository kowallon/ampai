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
  const isStartMissing = startRequired && texts.start.trim() === ''

  return (
    <>
      <TimeField
        label="Początek na nagraniu"
        buttonLabel="Ustaw początek"
        text={texts.start}
        required={startRequired}
        emptyError={isStartMissing ? 'Wpisz czas początku.' : undefined}
        player={player}
        onText={(start) => onTexts({ start })}
      />
      <TimeField
        label="Koniec na nagraniu"
        buttonLabel="Ustaw koniec"
        text={texts.end}
        player={player}
        onText={(end) => onTexts({ end })}
      />
    </>
  )
}

type TimeFieldProps = {
  label: string
  buttonLabel: string
  text: string
  /** The message about an empty field, if it cannot be empty. */
  emptyError?: string
  required?: boolean
  /** Marks the field in red, after a try to save without the time. */
  missing?: boolean
  player: PlayerCommands | null
  onText: (text: string) => void
}

export function TimeField({
  label,
  buttonLabel,
  text,
  emptyError,
  required,
  missing,
  player,
  onText,
}: TimeFieldProps) {
  const parsed = parseOptionalTime(text)
  return (
    <div className="link-row">
      <TextField
        label={label}
        placeholder="16:41"
        text={text}
        required={required}
        missing={missing}
        error={emptyError ?? ('error' in parsed ? parsed.error : null)}
        onText={onText}
      />
      <button
        type="button"
        disabled={!player}
        onClick={(event) => {
          const seconds = player?.getTime() ?? null
          if (seconds !== null) onText(formatTime(seconds))
          releaseFocusAfterMouseClick(event)
        }}
      >
        {buttonLabel}
      </button>
    </div>
  )
}
