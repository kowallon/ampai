import { formatDate } from '../match/matchLabels'
import { formatTime } from '../player/time'
import { formatCount, MATCH_FORMS, type CountForms } from '../team/counts'
import type { Rival, RivalMatch, RivalSetPiece } from './rival'

const SET_PIECE_FORMS: CountForms = ['stały fragment', 'stałe fragmenty', 'stałych fragmentów']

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

export function describeMatchRemoval(setPieceCount: number): string {
  return setPieceCount === 0
    ? 'Usunąć mecz na stałe?'
    : `Usunąć na stałe mecz i ${formatCount(setPieceCount, SET_PIECE_FORMS)}?`
}
