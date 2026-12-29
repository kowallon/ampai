import type { VideoLink } from '../player/youtubeLink'

/** Increase when the shape of Match changes, and convert older matches in matchUpgrade.ts. */
export const MATCH_FORMAT_VERSION = 7

export type TeamSide = 'home' | 'away'

export type Position = 'goalkeeper' | 'defender' | 'midfielder' | 'forward'

export type Player = {
  number: number
  position: Position | null
}

export type Team = {
  name: string
  players: Player[]
}

/** Times are seconds of the recording; null means "not marked yet". */
export type Half = {
  startSeconds: number | null
  endSeconds: number | null
  /** Direction seen on the recording. It only affects the view, not event positions. */
  homeAttacks: 'left' | 'right'
}

/** Only a timeout belongs to a team. */
export type BreakReason = { kind: 'timeout'; team: TeamSide } | { kind: 'var' } | { kind: 'other' }

/** A break is saved as soon as it starts, so its end and reason may still be missing. */
export type GameBreak = {
  id: string
  startSeconds: number
  endSeconds: number | null
  reason: BreakReason | null
}

/**
 * A place in percent of the pitch: x along its length, y across its width, from the top left corner.
 * In events the team with the ball always attacks to the right, so its goal to score is at x = 100.
 */
export type PitchPosition = { x: number; y: number }

type EventBase = {
  id: string
  /** Second of the recording. The match minute is always calculated from it. */
  seconds: number
  /** The team that shoots, takes the set piece or loses the ball; for an own goal, the one that gets it. */
  team: TeamSide
  position: PitchPosition
  note: string
  source: 'human' | 'ai'
  approved: boolean
  /** Chosen by the coach for the report. Goals are always there, so they do not need it. */
  highlighted: boolean
}

/** Null as the player number means "unknown". "None" is e.g. a goal straight from a free kick. */
export type Assist =
  | { kind: 'pass'; playerNumber: number | null; position: PitchPosition }
  | { kind: 'none' }

export type Shot = EventBase & {
  type: 'shot'
  /** Null means "unknown", because the number is not always visible. Always null for an own goal. */
  playerNumber: number | null
  /** An own goal is a goal of this team, but nobody in it took a shot. */
  result: 'goal' | 'saved' | 'missed' | 'blocked' | 'own-goal'
  /** The set piece that led to this shot. */
  setPieceId: string | null
  /** Null means "not filled in": the shot is not a goal, or it was saved before assists existed. */
  assist: Assist | null
  /**
   * Where the ball crossed the goal line, in percent of the goal width as the shooter sees it:
   * 0 is the left post, 100 the right one, and a missed shot can be outside them.
   * It does not depend on the direction of attack, so it never turns. Null means "not filled in".
   */
  aim: number | null
  /**
   * How high the ball was there, in percent of the goal height: 0 is the ground, 100 the crossbar,
   * and more is above the goal. Always null without the aim; shots saved earlier have only the aim.
   */
  aimHeight: number | null
  /** "Unknown" is the coach's answer; null means "not filled in". No other data about the goalkeeper. */
  goalkeeperHand: 'left' | 'right' | 'unknown' | null
}

export type SetPiece = EventBase & {
  type: 'set-piece'
  kind: 'free-kick' | 'corner' | 'kick-in' | 'penalty'
  result: 'shot' | 'kept' | 'lost'
}

export type DangerousLoss = EventBase & {
  type: 'dangerous-loss'
  playerNumber: number | null
  /** What the opponent did with the ball. */
  result: 'nothing' | 'shot' | 'goal'
}

export type MatchEvent = Shot | SetPiece | DangerousLoss

/**
 * One part of the way of the ball. It says only where the ball went, because each step starts
 * where the previous one ended. Null as the player number means "not filled in".
 */
export type AttackStep =
  | {
      kind: 'ground-pass' | 'high-pass' | 'dribble'
      to: PitchPosition
      playerNumber: number | null
    }
  | { kind: 'recovery'; at: PitchPosition; playerNumber: number | null }
  /** A run without the ball, so it does not change the place of the ball. */
  | { kind: 'run'; from: PitchPosition; to: PitchPosition; playerNumber: number | null }

/** The shot is only pointed at, so correcting its result also corrects the attack. */
export type AttackEnd =
  | { kind: 'shot'; shotId: string }
  | { kind: 'no-shot'; seconds: number; reason: 'loss' | 'set-piece' | 'other' | null }

/**
 * A key action: how one team built its attack. It is not an event, so no statistics count it.
 * It is saved as soon as it starts, so null means "not filled in yet".
 */
export type Attack = {
  id: string
  /** Second of the recording. The whole attack is in one half, without a break inside. */
  startSeconds: number
  /** Null while the attack is still going on; only one can be. */
  end: AttackEnd | null
  /** The attacking team. Without it there are no places, because they depend on its direction. */
  team: TeamSide | null
  startKind: 'recovery' | 'set-piece' | 'other' | null
  startPosition: PitchPosition | null
  attackType: 'counter' | 'positional' | 'set-piece' | 'other' | null
  steps: AttackStep[]
  note: string
  source: 'human' | 'ai'
  approved: boolean
}

export type Match = {
  formatVersion: typeof MATCH_FORMAT_VERSION
  id: string
  video: VideoLink | null
  /** "YYYY-MM-DD" */
  date: string
  competition: string
  teams: Record<TeamSide, Team>
  /** The team that the coach works with. */
  ownTeam: TeamSide
  score: Record<TeamSide, number | null>
  halfMinutes: number
  pitch: { lengthMeters: number; widthMeters: number }
  halves: [first: Half, second: Half]
  breaks: GameBreak[]
  events: MatchEvent[]
  attacks: Attack[]
  coachNotes: string
}

/** The half length and pitch size are only suggestions; the coach can change them in every match. */
export function createMatch(id: string, date: string): Match {
  return {
    formatVersion: MATCH_FORMAT_VERSION,
    id,
    video: null,
    date,
    competition: '',
    teams: {
      home: { name: '', players: [] },
      away: { name: '', players: [] },
    },
    ownTeam: 'home',
    score: { home: null, away: null },
    halfMinutes: 20,
    pitch: { lengthMeters: 60, widthMeters: 40 },
    halves: [
      { startSeconds: null, endSeconds: null, homeAttacks: 'right' },
      { startSeconds: null, endSeconds: null, homeAttacks: 'left' },
    ],
    breaks: [],
    events: [],
    attacks: [],
    coachNotes: '',
  }
}
