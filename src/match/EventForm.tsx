import { useEffect, useId, useRef, useState } from 'react'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import { formatTime } from '../player/time'
import type { PlayerCommands } from '../player/useYouTubePlayer'
import { acceptAssistHint, getAssistHint } from './assistHints'
import {
  getAssistKind,
  getAssistNumbers,
  getAssistPosition,
  getPickTarget,
  isAssistRequired,
  needsAssist,
} from './assists'
import { findAttackOfShot, getAttackOption, getLinkedAttack, linkShot, releaseShot } from './attacks'
import { Choices } from './Choices'
import { findSimilarEvents, getLinkedIds, getLinkOptions, setDraftLink } from './eventHints'
import { TextField } from './Field'
import type { Match, MatchEvent } from './match'
import {
  createEvent,
  findDraftProblem,
  findMissingParts,
  getPlayerNumbers,
  needsPlayer,
  putEvent,
  rememberAdded,
  setDraftTeam,
  setDraftTime,
  startDraft,
  undoAdded,
  type AddedEvent,
  type EventDraft,
  type MissingPart,
} from './matchEvents'
import { parseOptionalTime } from './matchFields'
import {
  ASSIST_LABELS,
  describeEvent,
  describeMatchTime,
  describePlayer,
  describeReleased,
  EVENT_LABELS,
  getTeamName,
  LOSS_RESULT_LABELS,
  SET_PIECE_KIND_LABELS,
  SET_PIECE_RESULT_LABELS,
  SHOT_RESULT_LABELS,
  toOptions,
} from './matchLabels'
import { needsAim } from './shotAim'
import { ShotAimFields } from './ShotAimFields'
import { useKeyShortcuts } from './useKeyShortcuts'

const EVENT_KEYS = { s: 'shot', f: 'set-piece', t: 'dangerous-loss' } as const

/** Asks about the team in a way that leaves no doubt whose event it is. */
const TEAM_QUESTIONS: Record<MatchEvent['type'], string> = {
  shot: 'Kto strzela?',
  'set-piece': 'Kto wykonuje?',
  'dangerous-loss': 'Kto stracił piłkę?',
}

type EventFormProps = {
  match: Match
  /** Null until the video is ready. */
  player: PlayerCommands | null
  /** Kept by the parent, because the pitch and the list also need it. */
  draft: EventDraft | null
  /** True while a key action is being described: the form is hidden, but remembers what Z undoes. */
  disabled: boolean
  /** What is missing is shown only after the first try to save. The pitch needs it too. */
  triedToSave: boolean
  onFailedSave: () => void
  /** Starts a draft and pauses the video. */
  onOpen: (draft: EventDraft) => void
  onDraft: (draft: EventDraft) => void
  /** Ends the draft, saved or not, and lets the video play on. */
  onClose: () => void
  onChange: (update: (match: Match) => Match) => void
}

export function EventForm({
  match,
  player,
  draft,
  disabled,
  triedToSave,
  onFailedSave,
  onOpen,
  onDraft,
  onClose,
  onChange,
}: EventFormProps) {
  const sectionRef = useRef<HTMLElement>(null)
  const [startProblem, setStartProblem] = useState<string | null>(null)
  /** Says what was just added, corrected or undone. */
  const [message, setMessage] = useState('')
  /** The only event that Z may remove. It is found by id, because it may be corrected later. */
  const [added, setAdded] = useState<AddedEvent | null>(null)
  const lastAdded = match.events.find(({ id }) => id === added?.id)
  const draftProblem = draft && triedToSave ? findDraftProblem(match, draft) : null
  const missing = draft && triedToSave ? findMissingParts(match, draft) : []
  const editedId = draft?.original?.id

  // The list is below the form, so on a small screen the opened form could stay out of view.
  useEffect(() => {
    if (editedId) sectionRef.current?.scrollIntoView({ block: 'nearest' })
  }, [editedId])

  const chooseType = (type: MatchEvent['type']) => {
    if (draft) {
      onDraft({ ...draft, type })
      return
    }
    const time = player?.getTime() ?? null
    if (!player || time === null) return
    const started = startDraft(match, type, time)
    setMessage('')
    if ('error' in started) {
      setStartProblem(started.error)
      return
    }
    onOpen(started.value)
  }

  const close = () => {
    setStartProblem(null)
    setMessage('')
    onClose()
  }

  const save = () => {
    if (!draft) return
    const created = createEvent(match, draft, crypto.randomUUID())
    if ('error' in created) {
      onFailedSave()
      return
    }
    const event = created.value
    const linkedIds = getLinkedIds(match, draft)
    const attack = getLinkedAttack(match, draft)
    onChange((current) => ({
      ...current,
      events: putEvent(current.events, event, linkedIds),
      attacks:
        attack && event.type === 'shot'
          ? linkShot(current.attacks, event, attack.id)
          : // The old time is known to fit the attack; the corrected one may not.
            releaseShot(current.attacks, draft.original ?? event),
    }))
    close()
    setMessage(`${draft.original ? 'Poprawiono' : 'Dodano'}: ${describeEvent(match, event)}.`)
    if (!draft.original) setAdded(rememberAdded(match.events, event))
  }

  const undo = () => {
    setStartProblem(null)
    if (!added || !lastAdded) {
      setMessage('Nie ma czego cofnąć. Wcześniejszą akcję możesz usunąć z listy.')
      return
    }
    const attack = findAttackOfShot(match.attacks, lastAdded.id)
    onChange((current) => ({
      ...current,
      events: undoAdded(current.events, added),
      attacks: releaseShot(current.attacks, lastAdded),
    }))
    setAdded(null)
    setMessage(
      `Cofnięto dodanie: ${describeEvent(match, lastAdded)}.` +
        (attack ? ` ${describeReleased(attack)}` : ''),
    )
  }

  const typeActions = Object.entries(EVENT_KEYS).map(
    ([key, type]) => [key, () => chooseType(type)] as const,
  )
  useKeyShortcuts(
    // Z waits until the open form is closed, so it is always clear which event it removes.
    { ...Object.fromEntries(typeActions), ...(draft ? { escape: close } : { z: undo }) },
    !disabled,
  )

  if (disabled) return null

  return (
    <section
      ref={sectionRef}
      className="card match-form event-form"
      aria-label="Zapis akcji"
      onClick={releaseFocusAfterMouseClick}
    >
      <div className="toggles" role="group" aria-label="Typ akcji">
        {Object.entries(EVENT_KEYS).map(([key, type]) => (
          <button
            key={type}
            type="button"
            disabled={!player && !draft}
            aria-pressed={draft?.type === type}
            onClick={() => chooseType(type)}
          >
            {EVENT_LABELS[type]} ({key.toUpperCase()})
          </button>
        ))}
      </div>
      <p className="save-status" role="status">
        {draft
          ? `${draft.original ? 'Poprawiasz: ' : ''}${EVENT_LABELS[draft.type]}, ${formatTime(draft.seconds)} (${describeMatchTime(match, draft.seconds)}). ${describePick(match, draft)}`
          : message}
      </p>
      {startProblem && !draft && (
        <p className="error" role="alert">
          {startProblem} Akcji nie dodano.
        </p>
      )}

      {draft ? (
        <>
          <DraftFields match={match} draft={draft} missing={missing} onDraft={onDraft} />
          <Hints match={match} draft={draft} onDraft={onDraft} />
          {/* After the hints, because a linked set piece changes what is suggested here. */}
          {needsAssist(draft) && (
            <AssistFields match={match} draft={draft} missing={missing} onDraft={onDraft} />
          )}
          {needsAim(draft) && <ShotAimFields match={match} draft={draft} onDraft={onDraft} />}
          {draft.original && <EditFields draft={draft} player={player} onDraft={onDraft} />}
          {draftProblem && (
            <p className="error" role="alert">
              {draftProblem} {draft.original ? 'Zmian' : 'Akcji'} jeszcze nie zapisano.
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
            <button type="button" disabled={!lastAdded} onClick={undo}>
              Cofnij dodanie (Z)
            </button>
          </div>
          <p className="hint">
            Wybierz typ w chwili akcji: film się zatrzyma, a czas zapisze się sam.
          </p>
        </>
      )}
    </section>
  )
}

type EditFieldsProps = {
  draft: EventDraft
  player: PlayerCommands | null
  onDraft: (draft: EventDraft) => void
}

/** Fields that only a saved event needs; a new one takes its time from the video. */
function EditFields({ draft, player, onDraft }: EditFieldsProps) {
  const noteId = useId()
  const time = parseOptionalTime(draft.timeText)

  return (
    <>
      <div className="link-row">
        <TextField
          label="Czas na nagraniu"
          placeholder="16:41"
          required
          text={draft.timeText}
          error={'error' in time ? time.error : time.value === null ? 'Wpisz czas akcji.' : null}
          onText={(text) => onDraft(setDraftTime(draft, text))}
        />
        <button
          type="button"
          disabled={!player}
          onClick={() => {
            const seconds = player?.getTime() ?? null
            if (seconds !== null) onDraft(setDraftTime(draft, formatTime(seconds)))
          }}
        >
          Ustaw czas z filmu
        </button>
      </div>
      <div className="field">
        <label htmlFor={noteId}>Notatka</label>
        <textarea
          id={noteId}
          rows={2}
          value={draft.note}
          onChange={(event) => onDraft({ ...draft, note: event.target.value })}
        />
      </div>
    </>
  )
}

type DraftFieldsProps = {
  match: Match
  draft: EventDraft
  onDraft: (draft: EventDraft) => void
}

/** The required parts to mark in red; empty until the first try to save. */
type MissingProps = { missing: MissingPart[] }

function DraftFields({ match, draft, missing, onDraft }: DraftFieldsProps & MissingProps) {
  const change = (changes: Partial<EventDraft>) => onDraft({ ...draft, ...changes })
  const teamLabels = {
    home: getTeamName(match, 'home'),
    away: getTeamName(match, 'away'),
  }
  const isOwnGoal = draft.type === 'shot' && draft.shotResult === 'own-goal'

  return (
    <>
      <Choices
        label={isOwnGoal ? 'Dla kogo gol?' : TEAM_QUESTIONS[draft.type]}
        options={toOptions(teamLabels)}
        chosen={draft.team}
        required
        missing={missing.includes('team')}
        onChoose={(team) => onDraft(setDraftTeam(draft, team))}
      />
      {draft.type === 'set-piece' && (
        <Choices
          label="Rodzaj"
          options={toOptions(SET_PIECE_KIND_LABELS)}
          chosen={draft.setPieceKind}
          required
          missing={missing.includes('kind')}
          onChoose={(setPieceKind) => change({ setPieceKind })}
        />
      )}
      {needsPlayer(draft) && (
        <Choices
          // Numbers depend on the team, but "unknown" can be chosen before it.
          label={draft.team ? 'Zawodnik' : 'Zawodnik (numery po wybraniu drużyny)'}
          options={toPlayerOptions(getPlayerNumbers(match, draft))}
          chosen={draft.player}
          required
          missing={missing.includes('player')}
          onChoose={(player) => change({ player })}
        />
      )}
      {draft.type === 'shot' && (
        <Choices
          label="Wynik"
          options={toOptions(SHOT_RESULT_LABELS)}
          chosen={draft.shotResult}
          required
          missing={missing.includes('result')}
          onChoose={(shotResult) => change({ shotResult })}
        />
      )}
      {draft.type === 'set-piece' && (
        <Choices
          label="Wynik"
          options={toOptions(SET_PIECE_RESULT_LABELS)}
          chosen={draft.setPieceResult}
          required
          missing={missing.includes('result')}
          onChoose={(setPieceResult) =>
            // Another result means that no shot came from this set piece.
            change({ setPieceResult, ...(setPieceResult !== 'shot' && { linkedIds: [] }) })
          }
        />
      )}
      {draft.type === 'dangerous-loss' && (
        <Choices
          label="Wynik"
          options={toOptions(LOSS_RESULT_LABELS)}
          chosen={draft.lossResult}
          required
          missing={missing.includes('result')}
          onChoose={(lossResult) => change({ lossResult })}
        />
      )}
    </>
  )
}

function AssistFields({ match, draft, missing, onDraft }: DraftFieldsProps & MissingProps) {
  const kind = getAssistKind(match, draft)
  const hint = getAssistHint(match, draft)

  return (
    <>
      {hint && (
        <div className="confirm" role="note">
          Ostatnie podanie na rysunku kluczowej akcji: {describePlayer(hint.playerNumber)}.
          <button type="button" onClick={() => onDraft(acceptAssistHint(draft, hint))}>
            Zapisz je jako asystę
          </button>
        </div>
      )}
      <Choices
        label="Asysta?"
        options={toOptions(ASSIST_LABELS)}
        chosen={kind}
        required={isAssistRequired(draft)}
        missing={missing.includes('assist')}
        onChoose={(assistKind) => onDraft({ ...draft, assistKind })}
      />
      {kind === 'pass' && (
        <>
          <Choices
            label={draft.team ? 'Podający' : 'Podający (numery po wybraniu drużyny)'}
            options={toPlayerOptions(getAssistNumbers(match, draft))}
            chosen={draft.assistPlayer}
            required
            missing={missing.includes('assist-player')}
            onChoose={(assistPlayer) => onDraft({ ...draft, assistPlayer })}
          />
          <Choices
            label="Kliknięcie w boisko zaznacza"
            options={[
              ['event', 'Miejsce strzału (żółte)'],
              ['assist', 'Miejsce podania (białe)'],
            ]}
            chosen={getPickTarget(draft)}
            onChoose={(pickTarget) => onDraft({ ...draft, pickTarget })}
          />
        </>
      )}
    </>
  )
}

/** Questions and warnings that depend on other saved events. They never block saving. */
function Hints({ match, draft, onDraft }: DraftFieldsProps) {
  const linkedIds = getLinkedIds(match, draft)
  // A saved event has already been checked, so the warning would only repeat itself.
  const similar = draft.original ? [] : findSimilarEvents(match, draft)
  const attackOption = getAttackOption(match, draft)
  const linkedAttack = getLinkedAttack(match, draft)
  const savedAttack = draft.original && findAttackOfShot(match.attacks, draft.original.id)

  return (
    <>
      {getLinkOptions(match, draft).map((event) => (
        <Choices
          key={event.id}
          label={
            event.type === 'set-piece'
              ? `Czy ten strzał padł po stałym fragmencie: ${describeEvent(match, event)}? „Tak” ustawi wynik tamtej akcji na „Strzał”.`
              : `Czy po tym stałym fragmencie padł strzał: ${describeEvent(match, event)}? „Tak” ustawi wynik tej akcji na „Strzał”.`
          }
          options={[
            ['yes', 'Tak'],
            ['no', 'Nie'],
          ]}
          chosen={linkedIds.includes(event.id) ? 'yes' : 'no'}
          onChoose={(answer) => onDraft(setDraftLink(draft, event.id, answer === 'yes'))}
        />
      ))}
      {attackOption && (
        <Choices
          label={`Czy ten strzał kończy kluczową akcję od ${formatTime(attackOption.startSeconds)}?`}
          options={[
            ['yes', 'Tak'],
            ['no', 'Nie'],
          ]}
          chosen={linkedAttack ? 'yes' : 'no'}
          onChoose={(answer) =>
            onDraft({ ...draft, attackId: answer === 'yes' ? attackOption.id : null })
          }
        />
      )}
      {savedAttack && !linkedAttack && (
        <p className="warning" role="note">
          Po zapisaniu ten strzał nie będzie już kończył akcji. {describeReleased(savedAttack)}
        </p>
      )}
      {similar.length > 0 && (
        <p className="warning" role="note">
          Podobna akcja jest już zapisana: {similar.map((event) => describeEvent(match, event)).join('; ')}.
          Jeśli to powtórka w transmisji, anuluj wpis.
        </p>
      )}
    </>
  )
}

/** Says what the next click on the pitch will do. */
function describePick(match: Match, draft: EventDraft): string {
  if (getPickTarget(draft) === 'event') {
    return draft.position ? 'Miejsce zaznaczone.' : 'Kliknij miejsce na boisku.'
  }
  if (draft.assistPosition) return 'Miejsce podania zaznaczone.'
  return getAssistPosition(match, draft)
    ? 'Miejsce podania wzięte ze stałego fragmentu. Kliknij boisko, aby je zmienić.'
    : 'Kliknij na boisku miejsce podania.'
}

function toPlayerOptions(numbers: number[]): [number | 'unknown', string][] {
  return [
    ...numbers.map((number): [number, string] => [number, String(number)]),
    ['unknown', 'Nieznany'],
  ]
}
