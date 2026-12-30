import { findShotOfAttack, type AttackFilter } from './attacks'
import type {
  Assist,
  Attack,
  AttackEnd,
  AttackStep,
  DangerousLoss,
  Match,
  MatchEvent,
  SetPiece,
  Shot,
  TeamSide,
} from './match'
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

export const ATTACK_START_LABELS: Record<NonNullable<Attack['startKind']>, string> = {
  recovery: 'Odbiór',
  'set-piece': 'Stały fragment',
  other: 'Inny początek',
}

export const ATTACK_TYPE_LABELS: Record<NonNullable<Attack['attackType']>, string> = {
  counter: 'Kontratak',
  positional: 'Atak pozycyjny',
  'set-piece': 'Po stałym fragmencie',
  other: 'Inny',
}

export const ATTACK_END_LABELS: Record<AttackEnd['kind'] | 'running', string> = {
  shot: 'Strzał',
  'no-shot': 'Bez strzału',
  running: 'Jeszcze trwa',
}

type NoShotReason = NonNullable<Extract<AttackEnd, { kind: 'no-shot' }>['reason']>

export const ATTACK_REASON_LABELS: Record<NoShotReason, string> = {
  loss: 'Strata',
  'set-piece': 'Wywalczony stały fragment',
  other: 'Inne',
}

export const ATTACK_FILTER_LABELS: Record<AttackFilter, string> = {
  all: 'Wszystkie',
  goal: 'Gole',
  shot: 'Strzały bez gola',
  'no-shot': 'Bez strzału',
}

export const ATTACK_STEP_LABELS: Record<AttackStep['kind'], string> = {
  'ground-pass': 'Podanie po ziemi',
  'high-pass': 'Podanie górą',
  dribble: 'Prowadzenie piłki',
  recovery: 'Odbiór',
  run: 'Ruch bez piłki',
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

/** Parts of a match, to say what differs between two versions of it. */
export const MATCH_PART_LABELS: Record<Exclude<keyof Match, 'id' | 'formatVersion'>, string> = {
  video: 'link do nagrania',
  date: 'data',
  competition: 'rozgrywki',
  teams: 'drużyny i zawodnicy',
  ownTeam: 'własna drużyna',
  score: 'wynik',
  halfMinutes: 'długość połowy',
  pitch: 'wymiary boiska',
  halves: 'czasy i kierunki połów',
  breaks: 'przerwy w grze',
  events: 'zdarzenia',
  attacks: 'kluczowe akcje',
  coachNotes: 'wnioski trenera',
}

/** "zdarzenia: 12, kluczowe akcje: 2", to tell two versions of one match apart. */
export function describeContents({ events, attacks }: Pick<Match, 'events' | 'attacks'>): string {
  return `zdarzenia: ${events.length}, kluczowe akcje: ${attacks.length}`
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

/** "9:50 · Czerwoni · Odbiór · Kontratak · Strzał: Gol"; parts not filled in are left out. */
export function describeAttack(match: Pick<Match, 'teams' | 'events'>, attack: Attack): string {
  return `${formatTime(attack.startSeconds)} · ${describeAttackDetails(match, attack)}`
}

/** The same without the time, for places that show it separately. */
export function describeAttackDetails(
  match: Pick<Match, 'teams' | 'events'>,
  attack: Attack,
): string {
  const { team, startKind, attackType } = attack
  return [
    ...(team ? [getTeamName(match, team)] : []),
    ...(startKind ? [ATTACK_START_LABELS[startKind]] : []),
    ...(attackType ? [ATTACK_TYPE_LABELS[attackType]] : []),
    describeAttackEnd(match, attack),
  ].join(' · ')
}

/** "2. Podanie górą, nr 7"; a run without the ball has no number of its own. */
export function describeStep({ kind, playerNumber }: AttackStep, number: number | null): string {
  return (
    (number === null ? '' : `${number}. `) +
    ATTACK_STEP_LABELS[kind] +
    (playerNumber === null ? '' : `, ${describePlayer(playerNumber)}`)
  )
}

/** The same for reading an attack, where it matters that nobody has filled in the player. */
export function describeStepWithPlayer(step: AttackStep, number: number | null): string {
  return describeStep(step, number) + (step.playerNumber === null ? ', zawodnik nieuzupełniony' : '')
}

/** "Strzał: Gol, nr 9"; nobody in the attacking team scored an own goal. */
export function describeAttackShot({
  result,
  playerNumber,
}: Pick<Shot, 'result' | 'playerNumber'>): string {
  const label = SHOT_RESULT_LABELS[result]
  return result === 'own-goal' ? label : `Strzał: ${label}, ${describePlayer(playerNumber)}`
}

/** What happens to the attack when it loses its shot. */
export function describeReleased({ startSeconds }: Attack): string {
  return `Kluczowa akcja od ${formatTime(startSeconds)} zostanie z efektem „bez strzału”.`
}

function describeAttackEnd(match: Pick<Match, 'events'>, { end }: Attack): string {
  if (!end) return ATTACK_END_LABELS.running
  if (end.kind === 'no-shot') {
    const reason = end.reason && ATTACK_REASON_LABELS[end.reason].toLowerCase()
    return ATTACK_END_LABELS['no-shot'] + (reason ? ` (${reason})` : '')
  }
  const shot = findShotOfAttack(match.events, { end })
  return ATTACK_END_LABELS.shot + (shot ? `: ${SHOT_RESULT_LABELS[shot.result]}` : '')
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

export function describePlayer(number: number | null): string {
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
