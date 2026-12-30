import { createMatch, type Attack, type Match, type Shot, type TeamSide } from '../match/match'

/** Invented matches for tests, small enough to be counted by hand. */
export function sampleMatch(
  id: string,
  date: string,
  home: string,
  away: string,
  changes: Partial<Match> = {},
): Match {
  const match = createMatch(id, date)
  match.teams.home.name = home
  match.teams.away.name = away
  Object.assign(match.halves[0], { startSeconds: 0, endSeconds: 1200 })
  Object.assign(match.halves[1], { startSeconds: 1500, endSeconds: 2700 })
  return { ...match, ...changes }
}

export function sampleShot(
  id: string,
  team: TeamSide,
  seconds: number,
  changes: Partial<Shot> = {},
): Shot {
  return {
    id,
    type: 'shot',
    seconds,
    team,
    position: { x: 80, y: 50 },
    note: '',
    source: 'human',
    approved: true,
    highlighted: false,
    playerNumber: 7,
    result: 'saved',
    setPieceId: null,
    assist: null,
    aim: null,
    aimHeight: null,
    goalkeeperHand: null,
    ...changes,
  }
}

export function sampleAttack(
  id: string,
  team: TeamSide,
  startSeconds: number,
  changes: Partial<Attack> = {},
): Attack {
  return {
    id,
    startSeconds,
    end: { kind: 'no-shot', seconds: startSeconds + 10, reason: 'loss' },
    team,
    startKind: 'recovery',
    startPosition: { x: 30, y: 40 },
    attackType: 'counter',
    steps: [],
    note: '',
    source: 'human',
    approved: true,
    ...changes,
  }
}
