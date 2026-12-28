import type { Match, TeamSide } from './match'
import { formatMatchMinute, getMatchMinute } from './matchMinute'

export const TEAM_LABELS: Record<TeamSide, string> = { home: 'Gospodarze', away: 'Goście' }

/** "Czerwoni – Niebiescy 2:0"; the score appears when both numbers are known. */
export function formatMatchTitle({ teams, score }: Pick<Match, 'teams' | 'score'>): string {
  const names = `${teams.home.name || TEAM_LABELS.home} – ${teams.away.name || TEAM_LABELS.away}`
  return score.home === null || score.away === null ? names : `${names} ${score.home}:${score.away}`
}

/** "1. połowa, minuta 20+1", or "poza grą" outside both halves. */
export function describeMatchTime(
  match: Pick<Match, 'halves' | 'halfMinutes'>,
  seconds: number,
): string {
  const minute = getMatchMinute(match, seconds)
  return minute ? `${minute.half}. połowa, minuta ${formatMatchMinute(minute)}` : 'poza grą'
}

/** "2026-12-28" as "28.12.2026" */
export function formatDate(date: string): string {
  return date.split('-').toReversed().join('.')
}

/** Today in the coach's time zone, as "YYYY-MM-DD". */
export function getToday(now = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}
