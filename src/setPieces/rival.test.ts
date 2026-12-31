import { expect, test } from 'vitest'
import {
  changeRivalMatch,
  countSetPieces,
  createSetPiece,
  findRivalByName,
  removeAttacker,
  removeRivalMatch,
  sortSetPieces,
} from './rival'
import { fullSetPiece, sampleRival } from './sampleRival'

test('usunięcie meczu usuwa tylko jego fragmenty', () => {
  const rival = sampleRival()
  const changed = removeRivalMatch(rival, 'nowy')

  expect(changed.matches.map(({ id }) => id)).toEqual(['stary'])
  expect(changed.setPieces.map(({ id }) => id)).toEqual(['s2'])
  expect(changed.notes).toBe(rival.notes)
  expect(rival).toEqual(sampleRival())
})

test('usunięcie zawodnika usuwa jego ruch, a reszta rysunku zostaje', () => {
  const setPiece = fullSetPiece('s1', 'nowy', 900)

  expect(removeAttacker(setPiece, 'a1')).toEqual({
    ...setPiece,
    attackers: [setPiece.attackers[1]],
    runs: [setPiece.runs[1]],
  })
})

test('zmiana jednego meczu nie zmienia drugiego ani fragmentów', () => {
  const rival = sampleRival()
  const changed = changeRivalMatch(rival, 'nowy', { opponent: 'Zieloni' })

  expect(changed.matches[0]).toEqual(rival.matches[0])
  expect(changed.matches[1]).toEqual({ ...rival.matches[1], opponent: 'Zieloni' })
  expect(changed.setPieces).toEqual(rival.setPieces)
})

test('fragmenty są w kolejności meczów i nagrania, a te bez czasu na końcu meczu', () => {
  const rival = sampleRival()
  rival.setPieces.unshift(createSetPiece('bez-czasu', 'nowy', null), createSetPiece('zero', 'nowy', 0))

  expect(sortSetPieces(rival).map(({ id }) => id)).toEqual(['zero', 's3', 's1', 'bez-czasu', 's2'])
  expect(countSetPieces(rival, 'nowy')).toBe(4)
})

test('rywala znajduje się mimo innej wielkości liter i odstępów', () => {
  const rivals = [sampleRival('a', 'Żółci Łódź'), sampleRival('b', 'Czerwoni')]

  expect(findRivalByName(rivals, ' żółci  ŁÓDŹ ')?.id).toBe('a')
  expect(findRivalByName(rivals, 'Żółci')).toBeUndefined()
})
