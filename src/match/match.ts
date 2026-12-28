import type { VideoLink } from '../player/youtubeLink'

/** Increase when the shape of Match changes, and convert older matches when reading them. */
export const MATCH_FORMAT_VERSION = 1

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

export type Match = {
  formatVersion: typeof MATCH_FORMAT_VERSION
  id: string
  video: VideoLink | null
  /** "YYYY-MM-DD" */
  date: string
  competition: string
  teams: Record<TeamSide, Team>
  score: Record<TeamSide, number | null>
  halfMinutes: number
  pitch: { lengthMeters: number; widthMeters: number }
  halves: [first: Half, second: Half]
  breaks: GameBreak[]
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
    score: { home: null, away: null },
    halfMinutes: 20,
    pitch: { lengthMeters: 60, widthMeters: 40 },
    halves: [
      { startSeconds: null, endSeconds: null, homeAttacks: 'right' },
      { startSeconds: null, endSeconds: null, homeAttacks: 'left' },
    ],
    breaks: [],
    coachNotes: '',
  }
}
