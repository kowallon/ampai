import { getReportAttacks } from '../match/attacks'
import type { Attack, Match, Shot, TeamSide } from '../match/match'
import { sortEvents } from '../match/matchEvents'
import { getTeamKey, getTeamNames } from '../match/teamNames'

/** A saved match in which the chosen team played, at home or away. */
export type TeamMatch = {
  match: Match
  side: TeamSide
  /** Empty when the rival has no name. */
  rivalKey: string
}

/** Whose shots and attacks to show: of the team, or of its rivals against it. */
export type Perspective = 'team' | 'rivals'

/** Keys of teams are in lower case, so no rival can have this one. */
export const ALL_RIVALS = 'ALL'

/** Every shot and attack stays with its match, because only the match knows its time and video. */
export type TeamShot = { key: string; match: Match; shot: Shot }
export type TeamAttack = { key: string; match: Match; attack: Attack }

/** Teams with names, in alphabetical order, with the number of matches that can be analysed. */
export function getTeams(matches: Match[]): { name: string; count: number }[] {
  return getTeamNames(matches).map((name) => ({
    name,
    count: findTeamMatches(matches, name).played.length,
  }))
}

/**
 * Matches of the team, the newest first. When both teams have this name, nobody knows
 * which one is meant, so such a match is only counted.
 */
export function findTeamMatches(
  matches: Match[],
  name: string,
): { played: TeamMatch[]; skipped: number } {
  const key = getTeamKey(name)
  const played: TeamMatch[] = []
  let skipped = 0
  for (const match of matches) {
    const [home, away] = [getTeamKey(match.teams.home.name), getTeamKey(match.teams.away.name)]
    if (home === key && away === key) skipped += 1
    else if (home === key) played.push({ match, side: 'home', rivalKey: away })
    else if (away === key) played.push({ match, side: 'away', rivalKey: home })
  }
  return { played: played.toSorted((a, b) => b.match.date.localeCompare(a.match.date)), skipped }
}

/** Each rival once, in alphabetical order; the one without a name is last. */
export function getRivals(played: TeamMatch[]): { key: string; name: string }[] {
  const names = getTeamNames(
    played.map(({ match, side }) => ({
      // The team itself is left out, so only its rivals stay on the list.
      teams: { ...match.teams, [side]: { name: '', players: [] } },
    })),
  )
  const rivals = names.map((name) => ({ key: getTeamKey(name), name }))
  const hasUnnamed = played.some(({ rivalKey }) => rivalKey === '')
  return hasUnnamed ? [...rivals, { key: '', name: 'bez nazwy' }] : rivals
}

export function chooseRival(played: TeamMatch[], rivalKey: string): TeamMatch[] {
  return rivalKey === ALL_RIVALS ? played : played.filter((item) => item.rivalKey === rivalKey)
}

/** The same shots as on the map in the report of each match. */
export function getTeamShots(played: TeamMatch[], perspective: Perspective): TeamShot[] {
  return played.flatMap(({ match, side }) =>
    sortEvents(match.events)
      .filter((event): event is Shot => event.type === 'shot')
      .filter(({ team }) => team === getShownSide(side, perspective))
      .map((shot) => ({ key: getKey(match, shot), match, shot })),
  )
}

/** The same complete attacks as in the report of each match. */
export function getTeamAttacks(played: TeamMatch[], perspective: Perspective): TeamAttack[] {
  return played.flatMap(({ match, side }) =>
    getReportAttacks(match.attacks, [getShownSide(side, perspective)]).map((attack) => ({
      key: getKey(match, attack),
      match,
      attack,
    })),
  )
}

function getShownSide(side: TeamSide, perspective: Perspective): TeamSide {
  if (perspective === 'team') return side
  return side === 'home' ? 'away' : 'home'
}

/** Two copies of one match have events with the same ids, so the match must be in the key too. */
function getKey(match: Match, { id }: { id: string }): string {
  return `${match.id}/${id}`
}
