import { useState } from 'react'
import { parseOptionalTime } from '../match/matchFields'
import { TimeField } from '../match/TimeFields'
import { useKeyShortcuts } from '../match/useKeyShortcuts'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import { formatTime } from '../player/time'
import type { PlayerCommands } from '../player/useYouTubePlayer'
import { createSetPiece, type Rival, type RivalSetPiece } from './rival'
import { describeSetPieceTime } from './rivalLabels'

/** The set piece being described. The original is null for a new one. */
export type SetPieceDraft = { original: RivalSetPiece | null; timeText: string }

type SetPieceFormProps = {
  matchId: string
  /** Null without a video, or until it is ready; the time can still be typed then. */
  player: PlayerCommands | null
  draft: SetPieceDraft | null
  onDraft: (draft: SetPieceDraft | null) => void
  onChange: (update: (rival: Rival) => Rival) => void
}

export function SetPieceForm({ matchId, player, draft, onDraft, onChange }: SetPieceFormProps) {
  const [wasPlaying, setWasPlaying] = useState(false)
  const [message, setMessage] = useState('')

  const start = () => {
    const seconds = player?.getTime() ?? null
    setWasPlaying(player?.isPlaying() ?? false)
    player?.pause()
    onDraft({ original: null, timeText: seconds === null ? '' : formatTime(seconds) })
  }

  const close = () => {
    setMessage('')
    onDraft(null)
    // A corrected set piece was opened from the list, so nothing was interrupted.
    if (wasPlaying) player?.play()
    setWasPlaying(false)
  }

  const save = () => {
    if (!draft) return
    const time = parseOptionalTime(draft.timeText)
    // The field already shows what is wrong.
    if ('error' in time) return
    const seconds = time.value
    const { original } = draft
    if (original) {
      onChange((current) => ({
        ...current,
        setPieces: current.setPieces.map((setPiece) =>
          setPiece.id === original.id ? { ...setPiece, seconds } : setPiece,
        ),
      }))
    } else {
      const added = createSetPiece(crypto.randomUUID(), matchId, seconds)
      onChange((current) => ({ ...current, setPieces: [...current.setPieces, added] }))
    }
    close()
    setMessage(`${original ? 'Poprawiono' : 'Dodano'} stały fragment: ${describeSetPieceTime({ seconds })}.`)
  }

  useKeyShortcuts(draft ? { escape: close } : { f: start }, true)

  return (
    <section
      className="card match-form event-form"
      aria-label="Zapis stałego fragmentu"
      onClick={releaseFocusAfterMouseClick}
    >
      {draft ? (
        <>
          <TimeField
            label="Czas na nagraniu (nieobowiązkowy)"
            buttonLabel="Ustaw czas z filmu"
            text={draft.timeText}
            player={player}
            onText={(timeText) => onDraft({ ...draft, timeText })}
          />
          <div className="toggles">
            <button type="button" className="primary" onClick={save}>
              Zapisz
            </button>
            <button type="button" onClick={close}>
              Anuluj (Esc)
            </button>
          </div>
        </>
      ) : (
        <div>
          <button type="button" className="primary" onClick={start}>
            Dodaj stały fragment (F)
          </button>
        </div>
      )}
      <p className="save-status" role="status">
        {!draft && message}
      </p>
    </section>
  )
}
