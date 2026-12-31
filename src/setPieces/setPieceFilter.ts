import { getSector, type Lane } from '../match/statistics'
import { sortRivalMatches, type Ending, type Rival, type RivalMatch, type RivalSetPiece } from './rival'
import { givesGoal, givesShot } from './setPieceSummary'

/** "missing" finds set pieces without the answer, which is not the same as the answer "no". */
type Answer<Value> = 'all' | 'missing' | NonNullable<Value>

export type SetPieceFilter = {
  kind: Answer<RivalSetPiece['kind']>
  /** Side of the attack from which the ball was played. */
  side: Answer<Lane>
  swing: Answer<RivalSetPiece['swing']>
  post: Answer<RivalSetPiece['post']>
  ending: Answer<Ending['kind'] | 'goal'>
  matchId: string
}

/** Cannot be the id of a match, because an id is never empty. */
export const ALL_MATCHES = ''

export const ALL_SET_PIECES: SetPieceFilter = {
  kind: 'all',
  side: 'all',
  swing: 'all',
  post: 'all',
  ending: 'all',
  matchId: ALL_MATCHES,
}

/** A set piece stays when it meets every condition; "all" is always met. */
export function matchesSetPieceFilter(setPiece: RivalSetPiece, filter: SetPieceFilter): boolean {
  const { kind, ball, swing, post, matchId } = setPiece
  return (
    matchesAnswer(kind, filter.kind) &&
    matchesAnswer(ball && getSector(ball).lane, filter.side) &&
    matchesAnswer(swing, filter.swing) &&
    matchesAnswer(post, filter.post) &&
    matchesEnding(setPiece, filter.ending) &&
    (filter.matchId === ALL_MATCHES || filter.matchId === matchId)
  )
}

function matchesAnswer<Value extends string>(value: Value | null, chosen: Answer<Value>): boolean {
  if (chosen === 'all') return true
  return chosen === 'missing' ? value === null : value === chosen
}

/** Counted in the same way as in the summary, so both always give the same number. */
function matchesEnding(setPiece: RivalSetPiece, chosen: SetPieceFilter['ending']): boolean {
  if (chosen === 'goal') return givesGoal(setPiece)
  if (chosen === 'shot') return givesShot(setPiece)
  return matchesAnswer(setPiece.ending?.kind ?? null, chosen)
}

export function isFiltered(filter: SetPieceFilter): boolean {
  return Object.values(filter).some((chosen) => chosen !== 'all' && chosen !== ALL_MATCHES)
}

/** Only matches with set pieces, newest first: the others would always give nothing. */
export function getMatchesToFilter({ matches, setPieces }: Rival): RivalMatch[] {
  return sortRivalMatches(matches).filter(({ id }) =>
    setPieces.some(({ matchId }) => matchId === id),
  )
}

/** Forgets a chosen match that was removed or has no set pieces any more. */
export function fitFilter(filter: SetPieceFilter, rival: Rival): SetPieceFilter {
  const isKnown = getMatchesToFilter(rival).some(({ id }) => id === filter.matchId)
  return isKnown ? filter : { ...filter, matchId: ALL_MATCHES }
}
