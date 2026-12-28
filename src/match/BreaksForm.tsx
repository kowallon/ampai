import { useEffect, useEffectEvent, useState } from 'react'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import { formatTime } from '../player/time'
import { isShortcutAllowed } from '../player/usePlayerShortcuts'
import type { PlayerCommands } from '../player/useYouTubePlayer'
import { findRunningBreak, isSameReason, readBreakTimes, sortBreaks, toggleBreak } from './gameBreaks'
import { formatTimes, hasSameTimes, type TimeTexts } from './halfTimes'
import type { BreakReason, GameBreak, Match } from './match'
import { describeMatchTime, TEAM_LABELS } from './matchLabels'
import { findTimeProblem } from './matchRules'
import { TimeFields } from './TimeFields'

type BreaksFormProps = {
  match: Match
  /** Null until the video is ready. */
  player: PlayerCommands | null
  onChange: (update: (match: Match) => Match) => void
}

/** Texts typed by the coach, by break id. A break without them shows its saved times. */
type Drafts = Record<string, TimeTexts>

export function BreaksForm({ match, player, onChange }: BreaksFormProps) {
  const [drafts, setDrafts] = useState<Drafts>({})
  const [toggleProblem, setToggleProblem] = useState<string | null>(null)
  const [draftProblem, setDraftProblem] = useState<string | null>(null)
  const running = findRunningBreak(match.breaks)

  /** Typed times are checked together, because one can fit only after another is changed. */
  const update = (breaks: GameBreak[], nextDrafts: Drafts) => {
    const typed = breaks.map((item) => {
      const texts = nextDrafts[item.id]
      return texts ? readBreakTimes(item, texts) : item
    })
    const problem = findTimeProblem({ ...match, breaks: typed })
    setDrafts(nextDrafts)
    setDraftProblem(problem)
    setToggleProblem(null)

    const next = problem ? breaks : typed
    const isUnchanged =
      next.length === match.breaks.length &&
      next.every((item, index) => hasSameTimes(item, match.breaks[index]!))
    if (!isUnchanged) onChange((current) => ({ ...current, breaks: next }))
  }

  const toggle = () => {
    const time = player?.getTime() ?? null
    if (time === null) return
    const result = toggleBreak(match, time, crypto.randomUUID())
    if ('error' in result) {
      setToggleProblem(result.error)
      return
    }
    // The end just taken from the video replaces whatever was typed for this break.
    update(result.value, running ? withoutDraft(drafts, running.id) : drafts)
  }

  useBreakShortcut(toggle, player !== null)

  const setReason = (id: string, reason: BreakReason) =>
    onChange((current) => ({
      ...current,
      breaks: current.breaks.map((item) => (item.id === id ? { ...item, reason } : item)),
    }))

  return (
    <section className="match-form" aria-label="Przerwy w grze">
      <div className="controls">
        <button
          type="button"
          disabled={!player}
          onClick={(event) => {
            toggle()
            releaseFocusAfterMouseClick(event)
          }}
        >
          {running ? 'Zakończ przerwę' : 'Zacznij przerwę'}
        </button>
        <span role="status">
          {running && `Trwa przerwa od ${formatTime(running.startSeconds)}.`}
        </span>
      </div>
      {toggleProblem && (
        <p className="error" role="alert">
          {toggleProblem} Przerwy nie zapisano.
        </p>
      )}
      <p className="hint">
        Klawisz P: początek i koniec przerwy w grze. Po kliknięciu w film użyj przycisku.
      </p>

      {draftProblem && (
        <p className="error" role="alert">
          {draftProblem} Tej zmiany nie zapisano.
        </p>
      )}
      <div className="fields">
        {sortBreaks(match.breaks).map((item) => {
          const texts = drafts[item.id] ?? formatTimes(item)
          return (
            <BreakFields
              key={item.id}
              match={match}
              gameBreak={item}
              texts={texts}
              player={player}
              onTexts={(changes) =>
                update(match.breaks, { ...drafts, [item.id]: { ...texts, ...changes } })
              }
              onReason={(reason) => setReason(item.id, reason)}
              onDelete={() =>
                update(
                  match.breaks.filter(({ id }) => id !== item.id),
                  withoutDraft(drafts, item.id),
                )
              }
            />
          )
        })}
      </div>
    </section>
  )
}

type BreakFieldsProps = {
  match: Match
  gameBreak: GameBreak
  texts: TimeTexts
  player: PlayerCommands | null
  onTexts: (changes: Partial<TimeTexts>) => void
  onReason: (reason: BreakReason) => void
  onDelete: () => void
}

function BreakFields({
  match,
  gameBreak,
  texts,
  player,
  onTexts,
  onReason,
  onDelete,
}: BreakFieldsProps) {
  const reasons: { reason: BreakReason; label: string }[] = [
    ...(['home', 'away'] as const).map((team) => ({
      reason: { kind: 'timeout' as const, team },
      label: `Na żądanie: ${match.teams[team].name || TEAM_LABELS[team]}`,
    })),
    { reason: { kind: 'var' }, label: 'VAR' },
    { reason: { kind: 'other' }, label: 'Inna' },
  ]

  return (
    <fieldset>
      <legend>
        Przerwa od {formatTime(gameBreak.startSeconds)} (
        {describeMatchTime(match, gameBreak.startSeconds)})
      </legend>
      <div className="toggles" role="group" aria-label="Rodzaj przerwy">
        {reasons.map(({ reason, label }) => (
          <button
            key={reason.kind === 'timeout' ? reason.team : reason.kind}
            type="button"
            aria-pressed={isSameReason(gameBreak.reason, reason)}
            onClick={(event) => {
              onReason(reason)
              releaseFocusAfterMouseClick(event)
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <TimeFields texts={texts} startRequired player={player} onTexts={onTexts} />
      <button type="button" onClick={onDelete}>
        Usuń przerwę
      </button>
    </fieldset>
  )
}

function useBreakShortcut(onPress: () => void, enabled: boolean) {
  // Always calls the newest function, without adding the listener again after every change.
  const press = useEffectEvent(onPress)

  useEffect(() => {
    if (!enabled) return
    const handleKeyDown = (event: KeyboardEvent) => {
      // With Caps Lock on, the browser reports "P".
      if (event.key.toLowerCase() !== 'p' || !isShortcutAllowed(event)) return
      event.preventDefault()
      if (!event.repeat) press()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [enabled])
}

function withoutDraft(drafts: Drafts, id: string): Drafts {
  return Object.fromEntries(Object.entries(drafts).filter(([key]) => key !== id))
}
