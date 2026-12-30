import type { Match } from '../match/match'
import { describeMatchTime, formatDate, formatMatchTitle } from '../match/matchLabels'

/** "Czerwoni – Niebiescy 2:0, 28.12.2026" */
export function describeMatch(match: Match): string {
  return `${formatMatchTitle(match)}, ${formatDate(match.date)}`
}

/** The same with the minute, for a shot or an attack among those from other matches. */
export function describeMoment(match: Match, seconds: number): string {
  return `${describeMatch(match)} · ${describeMatchTime(match, seconds)}`
}
