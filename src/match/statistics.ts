import type { Match, MatchEvent, PitchPosition, SetPiece, Shot, TeamSide } from './match'
import { isGoal } from './matchEvents'
import { getMatchMinute } from './matchMinute'
import {
  canHaveAim,
  getHandSide,
  getHeightLevel,
  getPostSide,
  type HandSide,
  type HeightLevel,
  type PostSide,
} from './shotAim'

export const ZONES = ['defence', 'middle', 'attack'] as const
export const LANES = ['left', 'center', 'right'] as const
export type Zone = (typeof ZONES)[number]
export type Lane = (typeof LANES)[number]

/** Where the pitch is divided, in percent of its length and of its width. */
export const SECTOR_BORDERS = [100 / 3, 200 / 3] as const

export type SetPieceStats = {
  count: number
  /** How many of them led to a shot or to a goal, not how many shots there were. */
  shots: number
  goals: number
}

export type PlayerStats = {
  /** Null means "unknown". */
  number: number | null
  shots: number
  goals: number
  assists: number
  dangerousLosses: number
}

export type AssistStats = {
  passes: number
  /** Where the passes came from, as seen by the attacking team. */
  sectors: Record<Zone, Record<Lane, number>>
  /** Goals without an assist, e.g. straight from a free kick. */
  none: number
  /** Goals for which the coach has not answered yet. */
  unfilled: number
}

export type ShotCount = { shots: number; onTarget: number; goals: number }

/** Only shots that reached the goal line: goals, saved and missed ones. */
export type DirectionStats = {
  posts: Record<PostSide, ShotCount>
  /** All shots on that side; low and high are only those whose height is filled in. */
  hands: Record<HandSide, Record<'all' | HeightLevel, ShotCount>>
  /** Shots that are not in posts, because their aim is not filled in. */
  withoutAim: number
  /** Shots that are not in hands, because the aim or the hand is not known. */
  withoutHand: number
  /** Shots whose height is not filled in, also those without the aim. */
  withoutHeight: number
}

export type TeamStats = {
  /** Includes own goals of the other team. */
  goals: number
  ownGoalsOfOpponent: number
  shots: number
  /** Goals and saved shots; a blocked shot is not on target. */
  shotsOnTarget: number
  dangerousLosses: number
  setPieces: Record<SetPiece['kind'], SetPieceStats>
  /** Only players with at least one event; the unknown one is last. */
  players: PlayerStats[]
  assists: AssistStats
  directions: DirectionStats
}

export type PeriodStats = Record<TeamSide, TeamStats>
export type MatchStats = { total: PeriodStats; halves: [first: PeriodStats, second: PeriodStats] }

/** All numbers of one match. It knows nothing about the screen, so many matches can be compared. */
export function calculateStats(
  match: Pick<Match, 'events' | 'halves' | 'halfMinutes' | 'pitch'>,
): MatchStats {
  // Looked for in the whole match, so a set piece keeps its goal in every period.
  const scoredFrom = new Set(
    match.events.flatMap((event) =>
      event.type === 'shot' && isGoal(event) && event.setPieceId ? [event.setPieceId] : [],
    ),
  )
  const calculate = (events: MatchEvent[]): PeriodStats => ({
    home: calculateTeam(events.filter(({ team }) => team === 'home'), scoredFrom, match.pitch),
    away: calculateTeam(events.filter(({ team }) => team === 'away'), scoredFrom, match.pitch),
  })
  const inHalf = (half: 1 | 2) =>
    match.events.filter(({ seconds }) => getMatchMinute(match, seconds)?.half === half)

  return { total: calculate(match.events), halves: [calculate(inHalf(1)), calculate(inHalf(2))] }
}

/** One of nine equal parts of the pitch. A place on a border belongs to the further or right one. */
export function getSector({ x, y }: PitchPosition): { zone: Zone; lane: Lane } {
  // The team attacks to the right, so its left side is at the top, where y = 0.
  return { zone: ZONES[getThird(x)]!, lane: LANES[getThird(y)]! }
}

function getThird(percent: number): number {
  return SECTOR_BORDERS.filter((border) => percent >= border).length
}

/** A blocked shot is not on target, and an own goal is not a shot. */
export function isOnTarget({ result }: Shot): boolean {
  return result === 'goal' || result === 'saved'
}

function calculateTeam(
  events: MatchEvent[],
  scoredFrom: Set<string>,
  pitch: Match['pitch'],
): TeamStats {
  const goals = events.filter(isGoal)
  // Nobody in this team took a shot when the other one scored an own goal.
  const shots = events.filter(
    (event): event is Shot => event.type === 'shot' && event.result !== 'own-goal',
  )
  const setPieces = events.filter((event) => event.type === 'set-piece')
  const countSetPieces = (kind: SetPiece['kind']): SetPieceStats => {
    const ofKind = setPieces.filter((event) => event.kind === kind)
    return {
      count: ofKind.length,
      shots: ofKind.filter(({ result }) => result === 'shot').length,
      goals: ofKind.filter(({ id }) => scoredFrom.has(id)).length,
    }
  }

  return {
    goals: goals.length,
    ownGoalsOfOpponent: goals.length - shots.filter(isGoal).length,
    shots: shots.length,
    shotsOnTarget: shots.filter(isOnTarget).length,
    dangerousLosses: events.filter(({ type }) => type === 'dangerous-loss').length,
    setPieces: {
      'free-kick': countSetPieces('free-kick'),
      corner: countSetPieces('corner'),
      'kick-in': countSetPieces('kick-in'),
      penalty: countSetPieces('penalty'),
    },
    players: calculatePlayers(events),
    assists: calculateAssists(shots),
    directions: calculateDirections(shots, pitch),
  }
}

function calculateDirections(allShots: Shot[], pitch: Match['pitch']): DirectionStats {
  const shots = allShots.filter(({ result }) => canHaveAim(result))
  const countShots = (counted: Shot[]): ShotCount => ({
    shots: counted.length,
    onTarget: counted.filter(isOnTarget).length,
    goals: counted.filter(isGoal).length,
  })
  const toPost = (side: PostSide) =>
    countShots(shots.filter((shot) => getPostSide(shot, pitch) === side))
  const toHand = (side: HandSide) => {
    const onSide = shots.filter((shot) => getHandSide(shot) === side)
    const atLevel = (level: HeightLevel) =>
      countShots(onSide.filter((shot) => getHeightLevel(shot) === level))
    return { all: countShots(onSide), low: atLevel('low'), high: atLevel('high') }
  }

  return {
    posts: {
      near: toPost('near'),
      far: toPost('far'),
      center: toPost('center'),
      front: toPost('front'),
    },
    hands: { hand: toHand('hand'), 'no-hand': toHand('no-hand'), center: toHand('center') },
    withoutAim: shots.filter((shot) => getPostSide(shot, pitch) === null).length,
    withoutHand: shots.filter((shot) => getHandSide(shot) === null).length,
    withoutHeight: shots.filter((shot) => getHeightLevel(shot) === null).length,
  }
}

function calculatePlayers(events: MatchEvent[]): PlayerStats[] {
  const players = new Map<number | null, PlayerStats>()
  const add = (number: number | null, field: Exclude<keyof PlayerStats, 'number'>) => {
    const player = players.get(number) ?? {
      number,
      shots: 0,
      goals: 0,
      assists: 0,
      dangerousLosses: 0,
    }
    players.set(number, { ...player, [field]: player[field] + 1 })
  }

  for (const event of events) {
    if (event.type === 'dangerous-loss') add(event.playerNumber, 'dangerousLosses')
    if (event.type !== 'shot' || event.result === 'own-goal') continue
    add(event.playerNumber, 'shots')
    if (event.result === 'goal') add(event.playerNumber, 'goals')
    if (event.assist?.kind === 'pass') add(event.assist.playerNumber, 'assists')
  }
  return [...players.values()].sort((a, b) => (a.number ?? Infinity) - (b.number ?? Infinity))
}

function calculateAssists(shots: Shot[]): AssistStats {
  const noPasses = () => ({ left: 0, center: 0, right: 0 })
  const stats: AssistStats = {
    passes: 0,
    sectors: { defence: noPasses(), middle: noPasses(), attack: noPasses() },
    none: 0,
    unfilled: 0,
  }
  for (const { result, assist } of shots) {
    if (result !== 'goal') continue
    if (!assist) {
      stats.unfilled += 1
    } else if (assist.kind === 'none') {
      stats.none += 1
    } else {
      const { zone, lane } = getSector(assist.position)
      stats.passes += 1
      stats.sectors[zone][lane] += 1
    }
  }
  return stats
}
