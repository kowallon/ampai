import type { Match } from './match'

/**
 * Names of teams from saved matches, each once and in alphabetical order.
 * "Wisła" and "wisła " are the same team; the spelling comes from the first match on the list.
 */
export function getTeamNames(matches: Pick<Match, 'teams'>[]): string[] {
  const names = new Map<string, string>()
  for (const { teams } of matches) {
    for (const { name } of [teams.home, teams.away]) {
      const trimmed = trimTeamName(name)
      const key = getTeamKey(name)
      if (trimmed && !names.has(key)) names.set(key, trimmed)
    }
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b, 'pl'))
}

/** The same for every spelling of one team; empty when the team has no name. */
export function getTeamKey(name: string): string {
  return trimTeamName(name).toLocaleLowerCase('pl')
}

function trimTeamName(name: string): string {
  return name.trim().replaceAll(/\s+/g, ' ')
}
