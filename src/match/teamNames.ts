import type { Match } from './match'

/**
 * Names of teams from saved matches, each once and in alphabetical order.
 * "Wisła" and "wisła " are the same team; the spelling comes from the first match on the list.
 */
export function getTeamNames(matches: Pick<Match, 'teams'>[]): string[] {
  const names = new Map<string, string>()
  for (const { teams } of matches) {
    for (const { name } of [teams.home, teams.away]) {
      const trimmed = name.trim().replaceAll(/\s+/g, ' ')
      const key = trimmed.toLocaleLowerCase('pl')
      if (trimmed && !names.has(key)) names.set(key, trimmed)
    }
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b, 'pl'))
}
