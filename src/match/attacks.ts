import type { Attack, Match, MatchEvent, Shot, TeamSide } from './match'
import { isGoal, type EventDraft } from './matchEvents'
import type { Parsed } from './matchFields'
import { findAttackProblem, findNewEventProblem } from './matchRules'

/** Only one attack can be without an end. */
export function findRunningAttack(attacks: Attack[]): Attack | undefined {
  return attacks.find(({ end }) => end === null)
}

/**
 * Ends the running attack without a shot, or starts a new one, depending on the saved match.
 * Returns the started or ended attack, or a message when the time does not fit.
 */
export function toggleAttack(match: Match, time: number, newId: string): Parsed<Attack> {
  const seconds = Math.floor(time)
  const running = findRunningAttack(match.attacks)
  const attack: Attack = running
    ? { ...running, end: { kind: 'no-shot', seconds, reason: null } }
    : {
        id: newId,
        startSeconds: seconds,
        end: null,
        team: null,
        startKind: null,
        startPosition: null,
        attackType: null,
        steps: [],
        note: '',
        source: 'human',
        approved: true,
      }
  const problem = running
    ? (findAttackProblem(match, attack) ?? findNewEventProblem(match, seconds))
    : findNewEventProblem(match, seconds)
  return problem ? { error: problem } : { value: attack }
}

/** Adds the attack or replaces the saved one with the same id. */
export function putAttack(attacks: Attack[], attack: Attack): Attack[] {
  return attacks.some(({ id }) => id === attack.id)
    ? attacks.map((saved) => (saved.id === attack.id ? attack : saved))
    : [...attacks, attack]
}

export function removeAttack(attacks: Attack[], id: string): Attack[] {
  return attacks.filter((attack) => attack.id !== id)
}

/** In the order of the recording. */
export function sortAttacks(attacks: Attack[]): Attack[] {
  return attacks.toSorted((a, b) => a.startSeconds - b.startSeconds)
}

/** What the coach still has to fill in. Only a complete attack may be in the report. */
export function getMissingParts({ team, startKind, startPosition, end }: Attack): string[] {
  return [
    ...(team ? [] : ['drużyna']),
    ...(startKind ? [] : ['rodzaj początku']),
    ...(startPosition ? [] : ['miejsce początku']),
    ...(end ? [] : ['efekt']),
  ]
}

export function findAttackOfShot(attacks: Attack[], shotId: string): Attack | undefined {
  return attacks.find(({ end }) => end?.kind === 'shot' && end.shotId === shotId)
}

export function findShotOfAttack(events: MatchEvent[], { end }: Pick<Attack, 'end'>): Shot | null {
  if (end?.kind !== 'shot') return null
  const shot = events.find(({ id }) => id === end.shotId)
  return shot?.type === 'shot' ? shot : null
}

/**
 * The attack that the shot from the form may end: the one already linked, or the running one.
 * Null when they do not fit together, e.g. because of another team.
 */
export function getAttackOption(match: Match, draft: EventDraft): Attack | null {
  const { type, team, seconds, original } = draft
  if (type !== 'shot' || !team) return null
  const attack =
    (original && findAttackOfShot(match.attacks, original.id)) ?? findRunningAttack(match.attacks)
  if (!attack || (attack.team && attack.team !== team)) return null
  // The shot is not saved yet, so only its time can be checked.
  const end = { kind: 'no-shot', seconds, reason: null } as const
  return findAttackProblem(match, { ...attack, end }) ? null : attack
}

/** The attack confirmed by the coach, if it still fits after later changes in the form. */
export function getLinkedAttack(match: Match, draft: EventDraft): Attack | null {
  const option = getAttackOption(match, draft)
  return option && option.id === draft.attackId ? option : null
}

/** Makes the shot the end of the attack. An attack without a team gets the one that shoots. */
export function linkShot(attacks: Attack[], shot: Shot, attackId: string): Attack[] {
  return attacks.map((attack) =>
    attack.id === attackId
      ? { ...attack, team: shot.team, end: { kind: 'shot', shotId: shot.id } }
      : attack,
  )
}

/**
 * Must be called when a shot disappears or stops being the end of its attack.
 * The attack stays and ends without a shot, in the second when the shot was.
 */
export function releaseShot(
  attacks: Attack[],
  { id, seconds }: Pick<MatchEvent, 'id' | 'seconds'>,
): Attack[] {
  return attacks.map((attack) =>
    attack.end?.kind === 'shot' && attack.end.shotId === id
      ? { ...attack, end: { kind: 'no-shot', seconds, reason: null } }
      : attack,
  )
}

/** Complete attacks of the shown teams, in the order of the match. */
export function getReportAttacks(attacks: Attack[], sides: TeamSide[]): Attack[] {
  return sortAttacks(attacks).filter(
    (attack) =>
      getMissingParts(attack).length === 0 && attack.team !== null && sides.includes(attack.team),
  )
}

export type AttackFilter = 'all' | 'goal' | 'shot' | 'no-shot'

export function filterAttacks(
  events: MatchEvent[],
  attacks: Attack[],
  filter: AttackFilter,
): Attack[] {
  return attacks.filter((attack) => matchesAttackFilter(events, attack, filter))
}

/** Chooses an attack by its effect; "shot" means a shot without a goal. The events are of its match. */
export function matchesAttackFilter(
  events: MatchEvent[],
  attack: Attack,
  filter: AttackFilter,
): boolean {
  if (filter === 'all') return true
  const shot = findShotOfAttack(events, attack)
  if (!shot) return filter === 'no-shot'
  return filter === (isGoal(shot) ? 'goal' : 'shot')
}
