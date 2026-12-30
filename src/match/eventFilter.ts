import type { Match, MatchEvent, TeamSide } from './match'
import { getMatchMinute } from './matchMinute'

export type EventFilter = {
  team: 'all' | TeamSide
  type: 'all' | MatchEvent['type']
  /** Each type has its own results, so it can be chosen only together with the type. */
  result: 'all' | MatchEvent['result']
  /** Shirt numbers belong to one team, so it can be chosen only together with the team. */
  player: 'all' | 'unknown' | number
  half: 'all' | 1 | 2
}

export const ALL_EVENTS: EventFilter = {
  team: 'all',
  type: 'all',
  result: 'all',
  player: 'all',
  half: 'all',
}

/** An event stays when it meets every condition; "all" is always met. */
export function filterEvents(
  match: Pick<Match, 'events' | 'halves' | 'halfMinutes'>,
  { team, type, result, player, half }: EventFilter,
): MatchEvent[] {
  return match.events.filter(
    (event) =>
      (team === 'all' || event.team === team) &&
      (type === 'all' || event.type === type) &&
      (result === 'all' || event.result === result) &&
      (player === 'all' || getEventPlayer(event) === player) &&
      (half === 'all' || getMatchMinute(match, event.seconds)?.half === half),
  )
}

/** Changes the filter and drops the conditions that no longer make sense after the change. */
export function changeFilter(filter: EventFilter, changes: Partial<EventFilter>): EventFilter {
  const next = { ...filter, ...changes }
  if (next.type !== filter.type) next.result = 'all'
  if (next.team !== filter.team || !canChoosePlayer(next)) next.player = 'all'
  return next
}

/** Set pieces are saved without a player. */
export function canChoosePlayer({ team, type }: EventFilter): boolean {
  return team !== 'all' && type !== 'set-piece'
}

export function isFiltering(filter: EventFilter): boolean {
  return Object.values(filter).some((value) => value !== 'all')
}

/**
 * Players with an event in the chosen team, also those no longer on its list; the unknown one is last.
 * The chosen player stays even without events, so the coach can see what is still filtered.
 */
export function getFilterPlayers(
  events: MatchEvent[],
  { team, player }: EventFilter,
): (number | 'unknown')[] {
  const players = new Set(
    events.filter((event) => event.team === team).map((event) => getEventPlayer(event)),
  )
  if (player !== 'all') players.add(player)
  const numbers = [...players].filter((value) => typeof value === 'number')
  return [...numbers.sort((a, b) => a - b), ...(players.has('unknown') ? ['unknown' as const] : [])]
}

/** The shooter or the one who lost the ball. An own goal and a set piece have nobody, not even unknown. */
function getEventPlayer(event: MatchEvent): number | 'unknown' | null {
  if (event.type === 'set-piece' || event.result === 'own-goal') return null
  return event.playerNumber ?? 'unknown'
}
