import { formatTime, parseTime } from '../player/time'
import { findAttackOfShot, findShotOfAttack } from './attacks'
import { convertAttack } from './eventPlaces'
import type { Attack, AttackEnd, Match, PitchPosition, Shot, TeamSide } from './match'
import { sortEvents } from './matchEvents'
import type { Parsed } from './matchFields'
import { findAttackProblem, findNewEventProblem } from './matchRules'

/** An attack usually ends with one of the first shots after its start. */
const SHOWN_SHOTS = 3

/**
 * An attack that the coach is describing. All its places are as seen on the screen.
 * Unlike an event, it can be saved with parts missing.
 */
export type AttackDraft = Pick<
  Attack,
  'team' | 'startKind' | 'startPosition' | 'attackType' | 'steps' | 'note'
> & {
  /** Null when the attack is being added to a saved shot. */
  original: Attack | null
  /** What the coach sees in the time fields; it may be incorrect. */
  startText: string
  endText: string
  endKind: AttackEnd['kind'] | 'running'
  shotId: string | null
  endReason: Extract<AttackEnd, { kind: 'no-shot' }>['reason']
}

export function editAttack(match: Match, attack: Attack): AttackDraft {
  const { team, startKind, startPosition, attackType, steps, note } = convertAttack(match, attack)
  const { end } = attack
  return {
    original: attack,
    team,
    startKind,
    startPosition,
    attackType,
    steps,
    note,
    startText: formatTime(attack.startSeconds),
    endText: end?.kind === 'no-shot' ? formatTime(end.seconds) : '',
    endKind: end?.kind ?? 'running',
    shotId: end?.kind === 'shot' ? end.shotId : null,
    endReason: end?.kind === 'no-shot' ? end.reason : null,
  }
}

/** Adds an attack to a saved shot. The coach still has to find its start on the recording. */
export function startAttackOfShot(shot: Shot): AttackDraft {
  return {
    original: null,
    team: shot.team,
    startKind: null,
    startPosition: null,
    attackType: null,
    steps: [],
    note: '',
    startText: '',
    endText: '',
    endKind: 'shot',
    shotId: shot.id,
    endReason: null,
  }
}

/** A second of the attack, which decides about the half shown on the pitch. */
export function getDraftSeconds(match: Match, draft: AttackDraft): number | null {
  return (
    parseTime(draft.startText) ??
    draft.original?.startSeconds ??
    match.events.find(({ id }) => id === draft.shotId)?.seconds ??
    null
  )
}

/** Shirt numbers and the shot belong to one team, so they do not survive a change of the team. */
export function setAttackTeam(match: Match, draft: AttackDraft, team: TeamSide): AttackDraft {
  if (draft.team === team) return draft
  const shot = match.events.find(({ id }) => id === draft.shotId)
  return {
    ...draft,
    team,
    shotId: shot?.team === team ? shot.id : null,
    steps: draft.steps.map((step) => ({ ...step, playerNumber: null })),
  }
}

/** The shot also says which team attacks. */
export function setAttackShot(match: Match, draft: AttackDraft, shotId: string): AttackDraft {
  const shot = match.events.find(({ id }) => id === shotId)
  return shot ? { ...setAttackTeam(match, draft, shot.team), shotId } : draft
}

/** Shots that may end this attack: the nearest ones after its start, and the chosen one. */
export function getShotOptions(match: Match, draft: AttackDraft): Shot[] {
  const startSeconds = parseTime(draft.startText)
  const possible = sortEvents(match.events)
    .filter((event) => event.type === 'shot')
    .filter((shot) => {
      if (shot.id === draft.shotId) return true
      const owner = findAttackOfShot(match.attacks, shot.id)
      if (owner && owner.id !== draft.original?.id) return false
      if (draft.team && shot.team !== draft.team) return false
      const end = { kind: 'shot', shotId: shot.id } as const
      return startSeconds !== null && !findAttackProblem(match, { startSeconds, end })
    })
  return possible.filter((shot, index) => index < SHOWN_SHOTS || shot.id === draft.shotId)
}

/** Turns the draft into an attack, or returns a message for the coach. */
export function createAttack(match: Match, draft: AttackDraft, newId: string): Parsed<Attack> {
  const { original, team, startKind, startPosition, attackType, steps, note } = draft
  const startSeconds = parseTime(draft.startText)
  if (startSeconds === null) return { error: 'Ustaw początek kluczowej akcji.' }
  const end = readEnd(draft)
  if ('error' in end) return end
  if (!team && startPosition) {
    return { error: 'Wybierz drużynę. Bez niej nie wiadomo, w którą stronę szła akcja.' }
  }
  const shot = findShotOfAttack(match.events, { end: end.value })
  if (shot && shot.team !== team) return { error: 'Ten strzał oddała druga drużyna.' }

  const times = { startSeconds, end: end.value }
  const problem =
    // Unchanged times are already accepted, as in the correction of an event.
    (startSeconds === original?.startSeconds ? null : findNewEventProblem(match, startSeconds)) ??
    findAttackProblem(match, times) ??
    findEndProblem(match, end.value, original)
  if (problem) return { error: problem }

  return {
    value: convertAttack(match, {
      ...times,
      id: original?.id ?? newId,
      team,
      startKind,
      startPosition,
      attackType,
      steps,
      note: note.trim(),
      source: original?.source ?? 'human',
      approved: original?.approved ?? true,
    }),
  }
}

/** Marks the start of the attack on the pitch. */
export function pickStart(draft: AttackDraft, startPosition: PitchPosition): AttackDraft {
  return { ...draft, startPosition }
}

function readEnd({ endKind, endText, endReason, shotId }: AttackDraft): Parsed<AttackEnd | null> {
  if (endKind === 'running') return { value: null }
  if (endKind === 'shot') {
    return shotId ? { value: { kind: 'shot', shotId } } : { error: 'Wybierz strzał z listy.' }
  }
  const seconds = parseTime(endText)
  return seconds === null
    ? { error: 'Ustaw koniec kluczowej akcji.' }
    : { value: { kind: 'no-shot', seconds, reason: endReason } }
}

/** A new end cannot be inside a break that is still going on. The shot has its own checks. */
function findEndProblem(match: Match, end: AttackEnd | null, original: Attack | null) {
  if (end?.kind !== 'no-shot') return null
  const saved = original?.end?.kind === 'no-shot' ? original.end.seconds : null
  return end.seconds === saved ? null : findNewEventProblem(match, end.seconds)
}
