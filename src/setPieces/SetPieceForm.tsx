import { useEffect, useId, useRef, useState } from 'react'
import { Choices } from '../match/Choices'
import { TextField } from '../match/Field'
import { GoalPicker } from '../match/GoalPicker'
import type { Match } from '../match/match'
import { toOptions } from '../match/matchLabels'
import { canHaveAim } from '../match/shotAim'
import { TimeField } from '../match/TimeFields'
import { useKeyShortcuts } from '../match/useKeyShortcuts'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import type { PlayerCommands } from '../player/useYouTubePlayer'
import type { Rival, RivalMatch, RivalSetPiece } from './rival'
import {
  describePlacedPlayer,
  describeSetPiece,
  ENDING_LABELS,
  KIND_LABELS,
  PASS_LABELS,
  POST_LABELS,
  RIVAL_SHOT_LABELS,
  SWING_LABELS,
  TOOL_HINTS,
  TOOL_LABELS,
} from './rivalLabels'
import {
  changeShot,
  clickMap,
  findMissingParts,
  finishDraft,
  getChosenPlayer,
  getDrawnSavedShot,
  getDrawnShot,
  parseChosenNumber,
  parseOptionalNumber,
  release,
  removeChosenPlayer,
  removePass,
  removeRun,
  setAttackerNumber,
  setEnding,
  setTool,
  startDraft,
  startMoving,
  undoArrow,
  type MissingSetPiecePart,
  type SetPieceDraft,
  type Tool,
} from './setPieceDraft'
import { MapLegend, SetPieceMap } from './SetPieceMap'

type SetPieceFormProps = {
  match: RivalMatch
  /** The set piece chosen from the list, drawn when nothing is being described. */
  shown: RivalSetPiece | null
  /** Numbers of this rival to suggest. */
  knownNumbers: number[]
  /** Null without a video, or until it is ready; the time can still be typed then. */
  player: PlayerCommands | null
  draft: SetPieceDraft | null
  onDraft: (draft: SetPieceDraft | null) => void
  onChange: (update: (rival: Rival) => Rival) => void
}

export function SetPieceForm({
  match,
  shown,
  knownNumbers,
  player,
  draft,
  onDraft,
  onChange,
}: SetPieceFormProps) {
  const sectionRef = useRef<HTMLElement>(null)
  const [wasPlaying, setWasPlaying] = useState(false)
  const [message, setMessage] = useState('')
  /** What is missing is shown only after the first try to save. */
  const [triedToSave, setTriedToSave] = useState(false)
  const finished = draft && finishDraft(draft)
  const editedId = draft && !draft.isNew ? draft.setPiece.id : null

  // The list is below the form, so the opened form could stay out of view.
  useEffect(() => {
    if (editedId) sectionRef.current?.scrollIntoView({ block: 'start' })
  }, [editedId])

  const start = () => {
    const seconds = player?.getTime() ?? null
    setWasPlaying(player?.isPlaying() ?? false)
    player?.pause()
    onDraft(startDraft(crypto.randomUUID(), match.id, seconds))
  }

  const close = () => {
    setMessage('')
    setTriedToSave(false)
    onDraft(null)
    // A corrected set piece was opened from the list, so nothing was interrupted.
    if (wasPlaying) player?.play()
    setWasPlaying(false)
  }

  const save = () => {
    if (!draft || !finished) return
    if ('error' in finished) {
      setTriedToSave(true)
      return
    }
    const saved = finished.value
    onChange((current) => ({
      ...current,
      setPieces: draft.isNew
        ? [...current.setPieces, saved]
        : current.setPieces.map((setPiece) => (setPiece.id === saved.id ? saved : setPiece)),
    }))
    close()
    setMessage(`${draft.isNew ? 'Dodano' : 'Poprawiono'} stały fragment: ${describeSetPiece(saved)}.`)
  }

  useKeyShortcuts(draft ? { escape: close } : { f: start }, true)

  return (
    <section
      ref={sectionRef}
      className="card match-form event-form"
      aria-label="Zapis stałego fragmentu"
      onClick={releaseFocusAfterMouseClick}
    >
      {draft ? (
        <>
          <DraftFields
            draft={draft}
            missing={triedToSave ? findMissingParts(draft) : []}
            size={match.pitch}
            knownNumbers={knownNumbers}
            player={player}
            onDraft={onDraft}
          />
          {triedToSave && finished && 'error' in finished && (
            <p className="error" role="alert">
              {finished.error} Fragmentu jeszcze nie zapisano.
            </p>
          )}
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
        <>
          <div>
            <button type="button" className="primary" onClick={start}>
              Dodaj stały fragment (F)
            </button>
          </div>
          {shown?.ball && <SavedMap setPiece={shown} size={match.pitch} />}
        </>
      )}
      <p className="save-status" role="status">
        {!draft && message}
      </p>
    </section>
  )
}

function SavedMap({ setPiece, size }: { setPiece: RivalSetPiece; size: Match['pitch'] }) {
  const shot = getDrawnSavedShot(setPiece)
  return (
    <div>
      <p>{describeSetPiece(setPiece)}</p>
      <SetPieceMap setPiece={setPiece} size={size} shot={shot} />
      <MapLegend label="Legenda mapy" drawn={[{ ...setPiece, shot }]} />
      {setPiece.note && <p className="printed-notes">{setPiece.note}</p>}
    </div>
  )
}

type DraftFieldsProps = {
  draft: SetPieceDraft
  /** The required parts to mark in red; empty until the first try to save. */
  missing: MissingSetPiecePart[]
  size: Match['pitch']
  knownNumbers: number[]
  player: PlayerCommands | null
  onDraft: (draft: SetPieceDraft) => void
}

function DraftFields({
  draft,
  missing,
  size,
  knownNumbers,
  player,
  onDraft,
}: DraftFieldsProps) {
  const noteId = useId()
  const { setPiece, tool, endingKind, chosen, runnerId } = draft
  const change = (changes: Partial<RivalSetPiece>) =>
    onDraft({ ...draft, setPiece: { ...setPiece, ...changes } })
  const isPlaceMissing = missing.includes('ball') || missing.includes('shot-position')
  const tools: [Tool, string][] = [
    ...toOptions(TOOL_LABELS),
    ...(endingKind === 'shot' ? [['shot', 'Miejsce strzału'] as [Tool, string]] : []),
  ]

  return (
    <>
      <Choices
        label="Rodzaj"
        options={toOptions(KIND_LABELS)}
        chosen={setPiece.kind}
        required
        missing={missing.includes('kind')}
        onChoose={(kind) => change({ kind })}
      />
      <div>
        <div className={isPlaceMissing ? 'required error' : 'required'}>
          {endingKind === 'shot' ? 'Mapa: miejsce piłki i strzału' : 'Mapa: miejsce piłki'}
        </div>
        <p role="status">{describeClick(draft)}</p>
        <SetPieceMap
          setPiece={setPiece}
          size={size}
          shot={getDrawnShot(draft)}
          markedIds={[chosen?.id, runnerId]}
          missing={isPlaceMissing}
          onPick={(place) => onDraft(clickMap(draft, place, size, crypto.randomUUID()))}
        />
        {draft.problem && (
          <p className="error" role="alert">
            {draft.problem}
          </p>
        )}
      </div>
      <PlayerFields draft={draft} knownNumbers={knownNumbers} onDraft={onDraft} />
      <Choices
        label="Kliknięcie w mapę dodaje"
        options={tools}
        chosen={tool}
        onChoose={(next) => onDraft(setTool(draft, next))}
      />
      <PassFields draft={draft} onDraft={onDraft} />
      <Choices
        label="Zakończenie (nieobowiązkowe)"
        options={toOptions(ENDING_LABELS)}
        chosen={endingKind}
        onChoose={(kind) => onDraft(setEnding(draft, kind))}
      />
      {endingKind === 'shot' && (
        <ShotFields
          draft={draft}
          isResultMissing={missing.includes('shot-result')}
          knownNumbers={knownNumbers}
          onDraft={onDraft}
        />
      )}
      <div className="fields">
        <Choices
          label="Piłka (nieobowiązkowe)"
          options={toOptions(SWING_LABELS)}
          chosen={setPiece.swing}
          // The second click takes the answer back, because none is needed.
          onChoose={(swing) => change({ swing: swing === setPiece.swing ? null : swing })}
        />
        <Choices
          label="Słupek (nieobowiązkowy)"
          options={toOptions(POST_LABELS)}
          chosen={setPiece.post}
          onChoose={(post) => change({ post: post === setPiece.post ? null : post })}
        />
      </div>
      <TimeField
        label="Czas na nagraniu (nieobowiązkowy)"
        buttonLabel="Ustaw czas z filmu"
        text={draft.timeText}
        player={player}
        onText={(timeText) => onDraft({ ...draft, timeText })}
      />
      <div className="field">
        <label htmlFor={noteId}>Notatka (nieobowiązkowa)</label>
        <textarea
          id={noteId}
          rows={2}
          value={setPiece.note}
          onChange={(event) => change({ note: event.target.value })}
        />
      </div>
    </>
  )
}

/** Says what the next click on the map will do. */
function describeClick({ isMoving, runnerId, setPiece, tool }: SetPieceDraft): string {
  if (isMoving) return 'Kliknij nowe miejsce zaznaczonego zawodnika.'
  const runner = setPiece.attackers.find(({ id }) => id === runnerId)
  if (!runner) return TOOL_HINTS[tool]
  const name = describePlacedPlayer({ role: 'attacker', number: runner.number })
  return `${name}: kliknij, dokąd pobiegł bez piłki.`
}

type PartProps = {
  draft: SetPieceDraft
  onDraft: (draft: SetPieceDraft) => void
}

/** Corrects the player chosen on the map. */
function PlayerFields({
  draft,
  knownNumbers,
  onDraft,
}: PartProps & { knownNumbers: number[] }) {
  const chosen = getChosenPlayer(draft)
  if (!chosen) {
    return <p className="hint">Kliknij ustawionego zawodnika, aby go poprawić lub usunąć.</p>
  }
  const { attackers, runs } = draft.setPiece
  const number = parseChosenNumber(draft)
  const free = knownNumbers.filter((known) => !attackers.some((attacker) => attacker.number === known))
  const hasRun = runs.some(({ attackerId }) => attackerId === chosen.id)

  return (
    <fieldset>
      <legend>{describePlacedPlayer(chosen)}</legend>
      {chosen.role === 'attacker' && (
        <TextField
          // A new field for every player, so it takes the focus again.
          key={chosen.id}
          autoFocus
          label="Numer (nieobowiązkowy)"
          inputMode="numeric"
          text={draft.numberText}
          suggestions={free.map(String)}
          error={'error' in number ? number.error : null}
          onText={(text) => onDraft(setAttackerNumber(draft, text))}
        />
      )}
      <div className="toggles">
        <button
          type="button"
          aria-pressed={draft.isMoving}
          onClick={() => onDraft(startMoving(draft))}
        >
          Przesuń
        </button>
        {hasRun && (
          <button type="button" onClick={() => onDraft(removeRun(draft, chosen.id))}>
            Usuń ruch
          </button>
        )}
        <button
          type="button"
          className="danger"
          onClick={() => onDraft(removeChosenPlayer(draft))}
        >
          Usuń zawodnika
        </button>
        <button type="button" onClick={() => onDraft(release(draft))}>
          Gotowe
        </button>
      </div>
    </fieldset>
  )
}

function PassFields({ draft, onDraft }: PartProps) {
  const { passes } = draft.setPiece
  return (
    <>
      <div>
        <button
          type="button"
          disabled={draft.arrows.length === 0 && !draft.runnerId}
          onClick={() => onDraft(undoArrow(draft))}
        >
          Cofnij ostatnią strzałkę
        </button>
      </div>
      {passes.length > 0 && (
        <ol className="event-list step-list" aria-label="Podania">
          {passes.map(({ kind }, index) => {
            const text = `${index + 1}. ${PASS_LABELS[kind]}`
            return (
              <li key={index}>
                <span className="step-text">{text}</span>
                <button
                  type="button"
                  className="danger"
                  aria-label={`Usuń: ${text}`}
                  onClick={() => onDraft(removePass(draft, index))}
                >
                  Usuń
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </>
  )
}

function ShotFields({
  draft,
  isResultMissing,
  knownNumbers,
  onDraft,
}: PartProps & { isResultMissing: boolean; knownNumbers: number[] }) {
  const { shot } = draft
  const number = parseOptionalNumber(shot.numberText)
  return (
    <fieldset>
      <legend>Strzał</legend>
      <Choices
        label="Wynik"
        options={toOptions(RIVAL_SHOT_LABELS)}
        chosen={shot.result}
        required
        missing={isResultMissing}
        onChoose={(result) => onDraft(changeShot(draft, { result }))}
      />
      {shot.result !== 'own-goal' && (
        <TextField
          label="Numer strzelca (nieobowiązkowy)"
          inputMode="numeric"
          text={shot.numberText}
          suggestions={knownNumbers.map(String)}
          error={'error' in number ? number.error : null}
          onText={(numberText) => onDraft(changeShot(draft, { numberText }))}
        />
      )}
      {canHaveAim(shot.result) && (
        <GoalPicker
          result={shot.result}
          marked={shot}
          onAim={(aim) => onDraft(changeShot(draft, aim))}
        />
      )}
    </fieldset>
  )
}
