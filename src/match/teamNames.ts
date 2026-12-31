import type { Match } from './match'

/**
 * Names of teams from saved matches, each once and in alphabetical order.
 * "Wisła" and "wisła " are the same team; the spelling comes from the first match on the list.
 */
export function getTeamNames(matches: Pick<Match, 'teams'>[]): string[] {
  return uniqueTeamNames(matches.flatMap(({ teams }) => [teams.home.name, teams.away.name]))
}

/** Each team once and in alphabetical order, with the first spelling on the list. */
export function uniqueTeamNames(names: string[]): string[] {
  const unique = new Map<string, string>()
  for (const name of names) {
    const trimmed = trimTeamName(name)
    const key = getTeamKey(name)
    if (trimmed && !unique.has(key)) unique.set(key, trimmed)
  }
  return [...unique.values()].sort((a, b) => a.localeCompare(b, 'pl'))
}

/** The same for every spelling of one team; empty when the team has no name. */
export function getTeamKey(name: string): string {
  return trimTeamName(name).toLocaleLowerCase('pl')
}

function trimTeamName(name: string): string {
  return name.trim().replaceAll(/\s+/g, ' ')
}
