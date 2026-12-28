import type { Assist, DangerousLoss, Match, MatchEvent, SetPiece, Shot, TeamSide } from './match'
import { formatTime } from '../player/time'
import { formatMatchMinute, getMatchMinute } from './matchMinute'
import type { HandSide, HeightLevel, PostSide } from './shotAim'
import type { ShotFilter } from './shotFilter'
import type { Lane, Zone } from './statistics'

export const TEAM_LABELS: Record<TeamSide, string> = { home: 'Gospodarze', away: 'Goście' }

export const EVENT_LABELS: Record<MatchEvent['type'], string> = {
  shot: 'Strzał',
  'set-piece': 'Stały fragment',
  'dangerous-loss': 'Groźna strata',
}

export const SHOT_RESULT_LABELS: Record<Shot['result'], string> = {
  goal: 'Gol',
  saved: 'Obroniony',
  missed: 'Niecelny',
  blocked: 'Zablokowany',
  'own-goal': 'Samobój rywala',
}

export const GOALKEEPER_HAND_LABELS: Record<NonNullable<Shot['goalkeeperHand']>, string> = {
  left: 'Lewa',
  right: 'Prawa',
  unknown: 'Nie wiem',
}

export const POST_SIDE_LABELS: Record<PostSide, string> = {
  near: 'Z boku, krótki słupek',
  far: 'Z boku, długi słupek',
  center: 'Z boku, środek bramki',
  front: 'Na wprost bramki',
}

export const HAND_SIDE_LABELS: Record<HandSide, string> = {
  hand: 'W stronę ręki',
  'no-hand': 'W stronę bez ręki',
  center: 'W środek bramki',
}

export const HEIGHT_LABELS: Record<HeightLevel, string> = { low: 'Nisko', high: 'Wysoko' }

export const SHOT_FILTER_LABELS: Record<ShotFilter['result'], string> = {
  all: 'Wszystkie',
  'on-target': 'Celne',
  missed: 'Niecelne',
  goal: 'Gole',
}

export const ZONE_LABELS: Record<Zone, string> = {
  defence: 'Obrona',
  middle: 'Środek',
  attack: 'Atak',
}

export const LANE_LABELS: Record<Lane, string> = {
  left: 'Lewa strona',
  center: 'Środek',
  right: 'Prawa strona',
}

export const ASSIST_LABELS: Record<Assist['kind'], string> = {
  pass: 'Tak',
  none: 'Bez asysty',
}

export const SET_PIECE_KIND_LABELS: Record<SetPiece['kind'], string> = {
  'free-kick': 'Wolny',
  corner: 'Rożny',
  'kick-in': 'Wkop',
  penalty: 'Karny',
}

export const SET_PIECE_RESULT_LABELS: Record<SetPiece['result'], string> = {
  shot: 'Strzał',
  kept: 'Utrzymana piłka',
  lost: 'Strata',
}

export const LOSS_RESULT_LABELS: Record<DangerousLoss['result'], string> = {
  nothing: 'Bez skutku',
  shot: 'Strzał rywala',
  goal: 'Gol rywala',
}

/** Labels as options for Choices, in the order in which they are written here. */
export function toOptions<Value extends string>(labels: Record<Value, string>): [Value, string][] {
  return Object.entries(labels) as [Value, string][]
}

export function getTeamName({ teams }: Pick<Match, 'teams'>, side: TeamSide): string {
  return teams[side].name || TEAM_LABELS[side]
}

/** "Czerwoni – Niebiescy 2:0"; the score appears when both numbers are known. */
export function formatMatchTitle({ teams, score }: Pick<Match, 'teams' | 'score'>): string {
  const names = `${getTeamName({ teams }, 'home')} – ${getTeamName({ teams }, 'away')}`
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

/** "10:00 · Strzał · Czerwoni · nr 7 · Gol", with the time of the recording. */
export function describeEvent(match: Pick<Match, 'teams'>, event: MatchEvent): string {
  return `${formatTime(event.seconds)} · ${describeAction(match, event)}`
}

/** The same without the time, for places that show it separately. */
export function describeAction(match: Pick<Match, 'teams'>, event: MatchEvent): string {
  return [
    EVENT_LABELS[event.type],
    getTeamName(match, event.team),
    ...describeDetails(event),
  ].join(' · ')
}

function describeDetails(event: MatchEvent): string[] {
  switch (event.type) {
    case 'shot':
      return [
        ...(event.result === 'own-goal' ? [] : [describePlayer(event.playerNumber)]),
        SHOT_RESULT_LABELS[event.result],
        ...(event.setPieceId === null ? [] : ['po stałym fragmencie']),
        ...(event.result === 'goal' ? [describeAssist(event.assist)] : []),
      ]
    case 'set-piece':
      return [SET_PIECE_KIND_LABELS[event.kind], SET_PIECE_RESULT_LABELS[event.result]]
    case 'dangerous-loss':
      return [describePlayer(event.playerNumber), LOSS_RESULT_LABELS[event.result]]
  }
}

function describeAssist(assist: Assist | null): string {
  if (!assist) return 'asysta nieuzupełniona'
  return assist.kind === 'none' ? 'bez asysty' : `asysta: ${describePlayer(assist.playerNumber)}`
}

function describePlayer(number: number | null): string {
  return number === null ? 'nieznany zawodnik' : `nr ${number}`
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
