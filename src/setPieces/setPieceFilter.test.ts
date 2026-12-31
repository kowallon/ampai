import { expect, test } from 'vitest'
import { removeRivalMatch } from './rival'
import { samplePatternRival } from './sampleRival'
import {
  ALL_SET_PIECES,
  fitFilter,
  getMatchesToFilter,
  isFiltered,
  matchesSetPieceFilter,
  type SetPieceFilter,
} from './setPieceFilter'

const rival = samplePatternRival()
const find = (changes: Partial<SetPieceFilter>) =>
  rival.setPieces
    .filter((setPiece) => matchesSetPieceFilter(setPiece, { ...ALL_SET_PIECES, ...changes }))
    .map(({ id }) => id)

test('bez filtrów zostają wszystkie fragmenty', () => {
  expect(find({})).toHaveLength(8)
  expect(isFiltered(ALL_SET_PIECES)).toBe(false)
  expect(isFiltered({ ...ALL_SET_PIECES, matchId: 'm1' })).toBe(true)
})

test.each<[Partial<SetPieceFilter>, string[]]>([
  [{ kind: 'corner' }, ['p1', 'p2', 'p4', 'p6']],
  [{ kind: 'free-kick' }, ['p3', 'p8']],
  [{ kind: 'kick-in' }, ['p5']],
  [{ side: 'left' }, ['p1', 'p4', 'p5', 'p6']],
  [{ side: 'center' }, ['p3']],
  [{ side: 'right' }, ['p2', 'p8']],
  [{ swing: 'in' }, ['p1', 'p4']],
  [{ swing: 'out' }, ['p2']],
  [{ post: 'near' }, ['p1', 'p4', 'p6']],
  [{ post: 'far' }, ['p2', 'p8']],
  [{ ending: 'kept' }, ['p5']],
  [{ ending: 'lost' }, ['p6']],
  [{ matchId: 'm2' }, ['p4', 'p5']],
])('filtr %o', (filter, expected) => {
  expect(find(filter)).toEqual(expected)
})

test('samobój jest golem, ale nie strzałem', () => {
  expect(find({ ending: 'shot' })).toEqual(['p1', 'p2', 'p3', 'p8'])
  expect(find({ ending: 'goal' })).toEqual(['p1', 'p3', 'p4'])
})

test('brak odpowiedzi to osobny wybór, a nie żadna z odpowiedzi', () => {
  expect(find({ kind: 'missing' })).toEqual(['p7'])
  expect(find({ side: 'missing' })).toEqual(['p7'])
  expect(find({ swing: 'missing' })).toEqual(['p3', 'p5', 'p6', 'p7', 'p8'])
  expect(find({ post: 'missing' })).toEqual(['p3', 'p5', 'p7'])
  expect(find({ ending: 'missing' })).toEqual(['p7'])
})

test('połączone filtry muszą być spełnione razem, także gdy nic nie zostaje', () => {
  expect(find({ kind: 'corner', side: 'left', post: 'near', ending: 'goal' })).toEqual(['p1', 'p4'])
  expect(find({ kind: 'corner', side: 'left', post: 'near', matchId: 'm3' })).toEqual(['p6'])
  expect(find({ kind: 'kick-in', ending: 'goal' })).toEqual([])
})

test('do wyboru są tylko mecze z fragmentami, a usunięty mecz przestaje filtrować', () => {
  expect(getMatchesToFilter(rival).map(({ id }) => id)).toEqual(['m1', 'm2', 'm3'])
  const chosen: SetPieceFilter = { ...ALL_SET_PIECES, kind: 'corner', matchId: 'm2' }
  expect(fitFilter(chosen, rival)).toEqual(chosen)

  const withoutMatch = removeRivalMatch(rival, 'm2')
  expect(getMatchesToFilter(withoutMatch).map(({ id }) => id)).toEqual(['m1', 'm3'])
  expect(fitFilter(chosen, withoutMatch)).toEqual({ ...ALL_SET_PIECES, kind: 'corner' })
  expect(getMatchesToFilter({ ...rival, setPieces: [] })).toEqual([])
})
