import type { PitchPosition, SetPiece, Shot } from '../match/match'
import { getTeamKey } from '../match/teamNames'
import type { VideoLink } from '../player/youtubeLink'

/** Separate from the version of a match. Increase it when the shape of Rival changes. */
export const RIVAL_FORMAT_VERSION = 1

/** One recording of the rival. It needs no players, halves or score, unlike the coach's own match. */
export type RivalMatch = {
  id: string
  video: VideoLink | null
  /** "YYYY-MM-DD" */
  date: string
  opponent: string
  pitch: { lengthMeters: number; widthMeters: number }
}

/** Null as the number means "unknown". */
export type Attacker = { id: string; position: PitchPosition; number: number | null }

export type Defender = { id: string; position: PitchPosition }

/** The first pass starts at the ball, each next one where the previous one ended. */
export type Pass = { kind: 'ground-pass' | 'high-pass'; to: PitchPosition }

/** A run starts where its attacker stands, so moving the attacker also moves its start. */
export type Run = { attackerId: string; to: PitchPosition }

/** Without the goalkeeper's hand, which is never asked about here. */
export type RivalShot = Pick<Shot, 'position' | 'playerNumber' | 'result' | 'aim' | 'aimHeight'>

export type Ending = { kind: 'shot'; shot: RivalShot } | { kind: 'kept' } | { kind: 'lost' }

/** Places are percents of the whole pitch, and the rival attacks right. Null means "not filled in". */
export type RivalSetPiece = {
  id: string
  matchId: string
  /** Second of the recording. */
  seconds: number | null
  /** A penalty is not analysed here. */
  kind: Exclude<SetPiece['kind'], 'penalty'> | null
  ball: PitchPosition | null
  swing: 'in' | 'out' | null
  post: 'near' | 'far' | null
  attackers: Attacker[]
  defenders: Defender[]
  goalkeeper: PitchPosition | null
  passes: Pass[]
  runs: Run[]
  ending: Ending | null
  note: string
  source: 'human' | 'ai'
  approved: boolean
}

/** Everything about one analysed team. It is saved as a whole, so its parts always fit together. */
export type Rival = {
  formatVersion: typeof RIVAL_FORMAT_VERSION
  id: string
  name: string
  matches: RivalMatch[]
  setPieces: RivalSetPiece[]
  /** The coach's conclusions. */
  notes: string
}

export function createRival(id: string, name: string): Rival {
  return { formatVersion: RIVAL_FORMAT_VERSION, id, name, matches: [], setPieces: [], notes: '' }
}

/** The pitch size is only a suggestion; the coach can change it in every match. */
export function createRivalMatch(id: string, date: string): RivalMatch {
  return { id, video: null, date, opponent: '', pitch: { lengthMeters: 60, widthMeters: 40 } }
}

export function createSetPiece(
  id: string,
  matchId: string,
  seconds: number | null,
): RivalSetPiece {
  return {
    id,
    matchId,
    seconds,
    kind: null,
    ball: null,
    swing: null,
    post: null,
    attackers: [],
    defenders: [],
    goalkeeper: null,
    passes: [],
    runs: [],
    ending: null,
    note: '',
    source: 'human',
    approved: true,
  }
}

/** "Wisła" and "wisła " are the same team. */
export function findRivalByName(rivals: Rival[], name: string): Rival | undefined {
  return rivals.find((rival) => getTeamKey(rival.name) === getTeamKey(name))
}

/** "Żółci (2)" when another rival already has this name. */
export function withFreeName(rival: Rival, rivals: Rival[]): Rival {
  const others = rivals.filter(({ id }) => id !== rival.id)
  let name = rival.name
  for (let count = 2; findRivalByName(others, name); count += 1) name = `${rival.name} (${count})`
  return { ...rival, name }
}

export function changeRivalMatch(
  rival: Rival,
  id: string,
  changes: Partial<Omit<RivalMatch, 'id'>>,
): Rival {
  return {
    ...rival,
    matches: rival.matches.map((match) => (match.id === id ? { ...match, ...changes } : match)),
  }
}

/** Removes the match together with its set pieces, which would have no recording. */
export function removeRivalMatch(rival: Rival, id: string): Rival {
  return {
    ...rival,
    matches: rival.matches.filter((match) => match.id !== id),
    setPieces: rival.setPieces.filter(({ matchId }) => matchId !== id),
  }
}

export function countSetPieces({ setPieces }: Rival, matchId: string): number {
  return setPieces.filter((setPiece) => setPiece.matchId === matchId).length
}

/** Removes the attacker together with the run, which would have no beginning. */
export function removeAttacker(setPiece: RivalSetPiece, id: string): RivalSetPiece {
  return {
    ...setPiece,
    attackers: setPiece.attackers.filter((attacker) => attacker.id !== id),
    runs: setPiece.runs.filter(({ attackerId }) => attackerId !== id),
  }
}

/** Shirt numbers already used for this rival, to be suggested. */
export function getKnownNumbers({ setPieces }: Pick<Rival, 'setPieces'>): number[] {
  const numbers = setPieces.flatMap(({ attackers, ending }) => [
    ...attackers.map(({ number }) => number),
    ending?.kind === 'shot' ? ending.shot.playerNumber : null,
  ])
  return [...new Set(numbers)].filter((number) => number !== null).sort((a, b) => a - b)
}

/** Newest first. */
export function sortRivalMatches(matches: RivalMatch[]): RivalMatch[] {
  return matches.toSorted((a, b) => b.date.localeCompare(a.date))
}

/** In the order of matches, then of the recording. Those without a time are last in their match. */
export function sortSetPieces({ matches, setPieces }: Rival): RivalSetPiece[] {
  return sortRivalMatches(matches).flatMap(({ id }) =>
    setPieces
      .filter(({ matchId }) => matchId === id)
      .sort((a, b) => compareTimes(a.seconds, b.seconds)),
  )
}

function compareTimes(a: number | null, b: number | null): number {
  if (a === null || b === null) return Number(a === null) - Number(b === null)
  return a - b
}
