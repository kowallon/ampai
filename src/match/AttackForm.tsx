import { useEffect, useId, useRef, useState } from 'react'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import { formatTime } from '../player/time'
import type { PlayerCommands } from '../player/useYouTubePlayer'
import {
  createAttack,
  editAttack,
  findMissingAttackParts,
  getAttackPick,
  getShotOptions,
  isTeamRequired,
  setAttackShot,
  setAttackTeam,
  type AttackDraft,
  type MissingAttackPart,
} from './attackDraft'
import { findRunningAttack, getMissingParts, putAttack, removeAttack, toggleAttack } from './attacks'
import { Choices } from './Choices'
import type { Match } from './match'
import {
  ATTACK_END_LABELS,
  ATTACK_REASON_LABELS,
  ATTACK_START_LABELS,
  ATTACK_STEP_LABELS,
  ATTACK_TYPE_LABELS,
  describeAttack,
  describeEvent,
  getTeamName,
  toOptions,
} from './matchLabels'
import { RemoveButton } from './RemoveButton'
import { StepFields } from './StepFields'
import { TimeField } from './TimeFields'
import { useKeyShortcuts } from './useKeyShortcuts'

type AttackFormProps = {
  match: Match
  /** Null until the video is ready. */
  player: PlayerCommands | null
  /** Kept by the parent, because the pitch and the lists also need it. */
  draft: AttackDraft | null
  /** True while an event is being described; only one thing can use the pitch at a time. */
  disabled: boolean
  /** Errors are shown only after the first try to save. */
  triedToSave: boolean
  onFailedSave: () => void
  onOpen: (draft: AttackDraft) => void
  onDraft: (draft: AttackDraft) => void
  onClose: () => void
  onChange: (update: (match: Match) => Match) => void
}

/** Marks the start and the end of a key action, and describes it at any time later. */
export function AttackForm({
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
}: AttackFormProps) {
  const sectionRef = useRef<HTMLElement>(null)
  const [message, setMessage] = useState('')
  const [toggleProblem, setToggleProblem] = useState<string | null>(null)
  const running = findRunningAttack(match.attacks)
  const created = draft && createAttack(match, draft, '')
  const isOpen = draft !== null

  // Opened from the lists below. The parent also holds the pitch, which the coach clicks first.
  useEffect(() => {
    if (isOpen) sectionRef.current?.parentElement?.scrollIntoView({ block: 'start' })
  }, [isOpen])

  const toggle = () => {
    const time = player?.getTime() ?? null
    if (time === null) return
    const toggled = toggleAttack(match, time, crypto.randomUUID())
    if ('error' in toggled) {
      setMessage('')
      setToggleProblem(toggled.error)
      return
    }
    const attack = toggled.value
    onChange((current) => ({ ...current, attacks: putAttack(current.attacks, attack) }))
    setToggleProblem(null)
    setMessage(attack.end ? 'Akcja zakończona bez strzału. Opiszesz ją z listy pod spodem.' : '')
  }

  const open = (opened: AttackDraft) => {
    setToggleProblem(null)
    setMessage('')
    onOpen(opened)
  }

  const close = () => {
    setToggleProblem(null)
    setMessage('')
    onClose()
  }

  const save = () => {
    if (!draft) return
    const result = createAttack(match, draft, crypto.randomUUID())
    if ('error' in result) {
      onFailedSave()
      return
    }
    const attack = result.value
    onChange((current) => ({ ...current, attacks: putAttack(current.attacks, attack) }))
    close()
    const missing = getMissingParts(attack)
    setMessage(
      `Zapisano kluczową akcję: ${describeAttack(match, attack)}.` +
        (missing.length > 0 ? ` Do uzupełnienia: ${missing.join(', ')}.` : ''),
    )
  }

  useKeyShortcuts(draft ? { escape: close } : { a: toggle }, !disabled)

  if (draft) {
    return (
      <section
        ref={sectionRef}
        className="card match-form event-form"
        aria-label="Kluczowa akcja"
        onClick={releaseFocusAfterMouseClick}
      >
        <p role="status">
          {draft.startText
            ? 'Opisujesz kluczową akcję. '
            : 'Cofnij film do początku akcji i kliknij „Ustaw początek”. '}
          {describePick(draft)}
        </p>
        {/* Right below the pitch, because the coach uses both by turns. */}
        {draft.startPosition && <StepFields match={match} draft={draft} onDraft={onDraft} />}
        <AttackFields
          match={match}
          player={player}
          draft={draft}
          missing={triedToSave ? findMissingAttackParts(draft) : []}
          onDraft={onDraft}
        />
        {triedToSave && created && 'error' in created && (
          <p className="error" role="alert">
            {created.error} Akcji jeszcze nie zapisano.
          </p>
        )}
        <div className="toggles">
          <button type="button" className="primary" onClick={save}>
            Zapisz akcję
          </button>
          <button type="button" onClick={close}>
            Anuluj (Esc)
          </button>
        </div>
      </section>
    )
  }

  return (
    <section
      className="card match-form event-form"
      aria-label="Kluczowa akcja"
      onClick={releaseFocusAfterMouseClick}
    >
      <div className="toggles">
        <button type="button" disabled={!player || disabled} onClick={toggle}>
          {running ? 'Koniec bez strzału (A)' : 'Początek akcji (A)'}
        </button>
        {running && (
          <>
            <button
              type="button"
              disabled={disabled}
              onClick={() => open(editAttack(match, running))}
            >
              Opisz
            </button>
            <RemoveButton
              label="Porzuć akcję"
              question="Porzucić trwającą akcję?"
              confirmLabel="Tak, porzuć"
              disabled={disabled}
              onRemove={() => {
                onChange((current) => ({
                  ...current,
                  attacks: removeAttack(current.attacks, running.id),
                }))
                setToggleProblem(null)
                setMessage('Porzucono akcję.')
              }}
            />
          </>
        )}
      </div>
      <p role="status">
        {running ? `Trwa kluczowa akcja od ${formatTime(running.startSeconds)}. ` : ''}
        {message}
      </p>
      {toggleProblem && (
        <p className="error" role="alert">
          {toggleProblem}{' '}
          {running
            ? 'Akcja nadal trwa: przewiń film, opisz ją albo porzuć.'
            : 'Akcji nie zaczęto.'}
        </p>
      )}
      <p className="hint">
        {running
          ? 'Gdy padnie strzał, zapisz go klawiszem S i potwierdź połączenie z akcją.'
          : 'Klawisz A zaznacza początek ważnego ataku, a film gra dalej.'}
      </p>
    </section>
  )
}

/** Says what the next click on the pitch will do. */
function describePick(draft: AttackDraft): string {
  const target = getAttackPick(draft)
  if (target === 'start') return 'Kliknij na boisku miejsce, w którym akcja się zaczęła.'
  if (target === 'run') {
    return draft.runFrom
      ? 'Kliknij, dokąd pobiegł zawodnik bez piłki.'
      : 'Kliknij, skąd ruszył zawodnik bez piłki, a potem dokąd pobiegł.'
  }
  const place = target === 'recovery' ? 'gdzie drużyna odebrała piłkę' : 'dokąd poszła piłka'
  return `${ATTACK_STEP_LABELS[target]}: kliknij, ${place}.`
}

type AttackFieldsProps = {
  match: Match
  player: PlayerCommands | null
  draft: AttackDraft
  /** The required parts to mark in red; empty until the first try to save. */
  missing: MissingAttackPart[]
  onDraft: (draft: AttackDraft) => void
}

function AttackFields({ match, player, draft, missing, onDraft }: AttackFieldsProps) {
  const noteId = useId()
  const change = (changes: Partial<AttackDraft>) => onDraft({ ...draft, ...changes })
  const teamLabels = { home: getTeamName(match, 'home'), away: getTeamName(match, 'away') }
  // A finished attack cannot start going on again, because another one may be going on now.
  const canRun = draft.original?.end === null
  const endOptions = toOptions(ATTACK_END_LABELS).filter(([kind]) => kind !== 'running' || canRun)
  const shots = draft.endKind === 'shot' ? getShotOptions(match, draft) : []

  return (
    <>
      <TimeField
        label="Początek akcji na nagraniu"
        buttonLabel="Ustaw początek"
        text={draft.startText}
        required
        missing={missing.includes('start')}
        player={player}
        onText={(startText) => change({ startText })}
      />
      <Choices
        label="Kto atakuje?"
        options={toOptions(teamLabels)}
        chosen={draft.team}
        required={isTeamRequired(draft)}
        missing={missing.includes('team')}
        onChoose={(team) => onDraft(setAttackTeam(match, draft, team))}
      />
      <Choices
        label="Od czego się zaczęło?"
        options={toOptions(ATTACK_START_LABELS)}
        chosen={draft.startKind}
        onChoose={(startKind) => change({ startKind })}
      />
      <Choices
        label="Rodzaj ataku (nieobowiązkowy)"
        options={toOptions(ATTACK_TYPE_LABELS)}
        chosen={draft.attackType}
        // The second click takes the answer back, because none is needed.
        onChoose={(type) => change({ attackType: type === draft.attackType ? null : type })}
      />
      <Choices
        label="Efekt"
        options={endOptions}
        chosen={draft.endKind}
        required
        onChoose={(endKind) => change({ endKind })}
      />
      {draft.endKind === 'shot' &&
        (shots.length > 0 ? (
          <Choices
            label="Który strzał?"
            options={shots.map((shot) => [shot.id, describeEvent(match, shot)])}
            chosen={draft.shotId}
            required
            missing={missing.includes('shot')}
            onChoose={(shotId) => onDraft(setAttackShot(match, draft, shotId))}
          />
        ) : (
          <p className={missing.includes('shot') ? 'error' : 'hint'}>
            Nie ma pasującego strzału po początku akcji. Najpierw zapisz strzał klawiszem S.
          </p>
        ))}
      {draft.endKind === 'no-shot' && (
        <>
          <TimeField
            label="Koniec akcji na nagraniu"
            buttonLabel="Ustaw koniec"
            text={draft.endText}
            required
            missing={missing.includes('end')}
            player={player}
            onText={(endText) => change({ endText })}
          />
          <Choices
            label="Dlaczego bez strzału? (nieobowiązkowe)"
            options={toOptions(ATTACK_REASON_LABELS)}
            chosen={draft.endReason}
            onChoose={(reason) => change({ endReason: reason === draft.endReason ? null : reason })}
          />
        </>
      )}
      <div className="field">
        <label htmlFor={noteId}>Notatka do akcji</label>
        <textarea
          id={noteId}
          rows={2}
          value={draft.note}
          onChange={(event) => change({ note: event.target.value })}
        />
      </div>
    </>
  )
}
