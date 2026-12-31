import type { Shot } from '../match/match'
import {
  ATTACK_STEP_LABELS,
  formatDate,
  SET_PIECE_KIND_LABELS,
  SET_PIECE_RESULT_LABELS,
  SHOT_RESULT_LABELS,
} from '../match/matchLabels'
import { formatTime } from '../player/time'
import { formatCount, MATCH_FORMS, type CountForms } from '../team/counts'
import type { Ending, Pass, Rival, RivalMatch, RivalSetPiece } from './rival'
import type { PlacedPlayer, PlayerRole, Tool } from './setPieceDraft'
import { summarizeSetPieces } from './setPieceSummary'

type Kind = NonNullable<RivalSetPiece['kind']>
export const KIND_LABELS: Record<Kind, string> = {
  corner: SET_PIECE_KIND_LABELS.corner,
  'free-kick': SET_PIECE_KIND_LABELS['free-kick'],
  'kick-in': SET_PIECE_KIND_LABELS['kick-in'],
}

export const SWING_LABELS: Record<NonNullable<RivalSetPiece['swing']>, string> = {
  in: 'Dochodząca',
  out: 'Odchodząca',
}

export const POST_LABELS: Record<NonNullable<RivalSetPiece['post']>, string> = {
  near: 'Krótki',
  far: 'Długi',
}

export const ENDING_LABELS: Record<Ending['kind'], string> = SET_PIECE_RESULT_LABELS

/** Here the analysed rival attacks, so an own goal was scored by the other team. */
export const RIVAL_SHOT_LABELS: Record<Shot['result'], string> = {
  ...SHOT_RESULT_LABELS,
  'own-goal': 'Samobój broniących',
}

export const ROLE_LABELS: Record<PlayerRole, string> = {
  attacker: 'Atakujący',
  defender: 'Broniący',
  goalkeeper: 'Bramkarz',
}

export const PASS_LABELS: Record<Pass['kind'], string> = {
  'ground-pass': ATTACK_STEP_LABELS['ground-pass'],
  'high-pass': ATTACK_STEP_LABELS['high-pass'],
}

export const RUN_LABEL = ATTACK_STEP_LABELS.run

export const TOOL_LABELS: Record<Exclude<Tool, 'shot'>, string> = {
  ball: 'Piłka',
  ...ROLE_LABELS,
  ...PASS_LABELS,
  run: RUN_LABEL,
}

/** Says what the next click on the map does. */
export const TOOL_HINTS: Record<Tool, string> = {
  ball: 'Kliknij miejsce, z którego wykonano stały fragment.',
  attacker: 'Kliknij miejsce atakującego i wpisz jego numer, jeśli go widać.',
  defender: 'Kliknij miejsce broniącego.',
  goalkeeper: 'Kliknij miejsce bramkarza.',
  'ground-pass': 'Kliknij, dokąd poszło podanie po ziemi: w miejsce albo w zawodnika.',
  'high-pass': 'Kliknij, dokąd poszło podanie górą: w miejsce albo w zawodnika.',
  run: 'Kliknij atakującego, który ruszył bez piłki, a potem miejsce, do którego pobiegł.',
  shot: 'Kliknij miejsce, z którego padł strzał, albo zawodnika, który strzelał.',
}

/** A goal is also a shot here, unless the defending team scored it. */
export const ENDING_FILTER_LABELS = {
  shot: ENDING_LABELS.shot,
  goal: SHOT_RESULT_LABELS.goal,
  kept: ENDING_LABELS.kept,
  lost: ENDING_LABELS.lost,
}

const SET_PIECE_FORMS: CountForms = ['stały fragment', 'stałe fragmenty', 'stałych fragmentów']
/** After "z": z 1 meczu, z 2 meczów. */
const FROM_MATCHES_FORMS: CountForms = ['meczu', 'meczów', 'meczów']
const FROM_SET_PIECES_FORMS: CountForms = [
  'stałego fragmentu',
  'stałych fragmentów',
  'stałych fragmentów',
]

/** Parts of a rival, to say what differs between two versions of it. */
export const RIVAL_PART_LABELS: Record<Exclude<keyof Rival, 'id' | 'formatVersion'>, string> = {
  name: 'nazwa',
  matches: 'mecze',
  setPieces: 'stałe fragmenty',
  notes: 'wnioski trenera',
}

/** "2 mecze, 5 stałych fragmentów" */
export function describeRival({ matches, setPieces }: Rival): string {
  return `${formatCount(matches.length, MATCH_FORMS)}, ${formatCount(setPieces.length, SET_PIECE_FORMS)}`
}

/** "Czerwoni, 28.12.2026" */
export function describeRivalMatch({ opponent, date }: RivalMatch): string {
  return `${opponent || 'Przeciwnik nieuzupełniony'}, ${formatDate(date)}`
}

export function describeSetPieceTime({ seconds }: Pick<RivalSetPiece, 'seconds'>): string {
  return seconds === null ? 'bez czasu' : formatTime(seconds)
}

/** "16:41, Rożny, strzał: gol"; parts not filled in are left out. */
export function describeSetPiece(setPiece: RivalSetPiece): string {
  const { kind, ending } = setPiece
  return [
    describeSetPieceTime(setPiece),
    ...(kind ? [KIND_LABELS[kind]] : []),
    ...(ending ? [describeEnding(ending).toLowerCase()] : []),
  ].join(', ')
}

/** "16:41, Rożny, Czerwoni, 28.12.2026" */
export function describeSetPieceWithMatch(setPiece: RivalSetPiece, { matches }: Rival): string {
  const match = matches.find(({ id }) => id === setPiece.matchId)
  return `${describeSetPiece(setPiece)}${match ? `, ${describeRivalMatch(match)}` : ''}`
}

/** "3 stałe fragmenty z 2 meczów", so a count is never shown without its basis. */
export function describeBasis(setPieces: RivalSetPiece[]): string {
  const count = formatCount(setPieces.length, SET_PIECE_FORMS)
  return setPieces.length === 0 ? count : `${count} ${describeSource(setPieces)}`
}

/** "Pokazane 3 z 10 stałych fragmentów, z 2 meczów." */
export function describeFiltered(visible: RivalSetPiece[], total: number): string {
  const count = `Pokazane ${visible.length} z ${formatCount(total, FROM_SET_PIECES_FORMS)}`
  return visible.length === 0 ? `${count}.` : `${count}, ${describeSource(visible)}.`
}

function describeSource(setPieces: RivalSetPiece[]): string {
  const { matches } = summarizeSetPieces(setPieces)
  return `z ${formatCount(matches, FROM_MATCHES_FORMS)}`
}

function describeEnding(ending: Ending): string {
  const label = ENDING_LABELS[ending.kind]
  return ending.kind === 'shot' ? `${label}: ${RIVAL_SHOT_LABELS[ending.shot.result]}` : label
}

/** What a saved set piece still needs. Those saved before the map existed have only a time. */
export function getMissingParts({ kind, ball }: RivalSetPiece): string[] {
  return [...(kind ? [] : ['rodzaj']), ...(ball ? [] : ['miejsce piłki'])]
}

/** "Atakujący nr 7", "Broniący" */
export function describePlacedPlayer({ role, number }: Pick<PlacedPlayer, 'role' | 'number'>) {
  const label = ROLE_LABELS[role]
  if (role !== 'attacker') return label
  return number === null ? `${label} bez numeru` : `${label} nr ${number}`
}

/** Read out instead of the map. */
export function describeMap(
  setPiece: RivalSetPiece,
  shot: object | null,
  title = 'Połowa boiska z bramką na górze',
): string {
  const { ball, attackers, defenders, goalkeeper, passes, runs } = setPiece
  const parts = [
    ...(ball ? ['piłka'] : []),
    ...(attackers.length > 0 ? [`atakujący: ${attackers.length}`] : []),
    ...(defenders.length > 0 ? [`broniący: ${defenders.length}`] : []),
    ...(goalkeeper ? ['bramkarz'] : []),
    ...(passes.length > 0 ? [`podania: ${passes.length}`] : []),
    ...(runs.length > 0 ? [`ruch bez piłki: ${runs.length}`] : []),
    ...(shot ? ['strzał'] : []),
  ]
  return `${title}: ${parts.join(', ') || 'nic nie zaznaczono'}`
}

/** Read out instead of the common map. */
export function describeCommonMap(setPieces: RivalSetPiece[]): string {
  const { endings } = summarizeSetPieces(setPieces)
  const balls = setPieces.filter(({ ball }) => ball).length
  const passes = setPieces.filter(({ ball, passes: [first] }) => ball && first).length
  return [
    `Wspólna mapa: miejsca piłki: ${balls}`,
    `pierwsze podania: ${passes}`,
    `strzały: ${endings.counts.shot}`,
    ...(endings.counts['own-goal'] > 0 ? [`samobóje broniących: ${endings.counts['own-goal']}`] : []),
  ].join(', ')
}

export function describeMatchRemoval(setPieceCount: number): string {
  return setPieceCount === 0
    ? 'Usunąć mecz na stałe?'
    : `Usunąć na stałe mecz i ${formatCount(setPieceCount, SET_PIECE_FORMS)}?`
}
