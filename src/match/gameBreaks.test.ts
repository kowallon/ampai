import { expect, test } from 'vitest'
import { readBreakTimes, toggleBreak } from './gameBreaks'
import { createMatch, type GameBreak, type Match } from './match'

/** The halves last from 100 to 1300 and from 2000 to 3200 seconds. */
function matchWith(...breaks: GameBreak[]): Match {
  const match = createMatch('mecz-1', '2026-12-28')
  Object.assign(match.halves[0], { startSeconds: 100, endSeconds: 1300 })
  Object.assign(match.halves[1], { startSeconds: 2000, endSeconds: 3200 })
  return { ...match, breaks }
}

function gameBreak(id: string, startSeconds: number, endSeconds: number | null): GameBreak {
  return { id, startSeconds, endSeconds, reason: { kind: 'var' } }
}

test('pierwsze użycie zaczyna przerwę bez końca i rodzaju', () => {
  expect(toggleBreak(matchWith(), 200.9, 'nowa')).toEqual({
    value: [{ id: 'nowa', startSeconds: 200, endSeconds: null, reason: null }],
  })
})

test('drugie użycie kończy trwającą przerwę i zostawia jej rodzaj', () => {
  const match = matchWith(gameBreak('a', 200, 260), gameBreak('b', 400, null))

  expect(toggleBreak(match, 460.7, 'nowa')).toEqual({
    value: [gameBreak('a', 200, 260), gameBreak('b', 400, 460)],
  })
})

test.each<[string, GameBreak[], number, string]>([
  ['między połowami', [], 1500, 'nie trwa żadna połowa'],
  ['w środku innej', [gameBreak('a', 200, 260)], 230, 'nakładają się'],
  ['koniec w tej samej sekundzie', [gameBreak('a', 200, null)], 200.8, 'musi być później'],
  ['koniec przed początkiem', [gameBreak('a', 200, null)], 150, 'musi być później'],
  ['koniec po początku następnej', [gameBreak('a', 200, null), gameBreak('b', 500, 560)], 510, 'nakładają się'],
  ['koniec po połowie', [gameBreak('a', 200, null)], 1400, 'wychodzi poza połowę'],
])('odrzuca: %s', (_name, breaks, seconds, message) => {
  expect(toggleBreak(matchWith(...breaks), seconds, 'nowa')).toEqual({
    error: expect.stringContaining(message),
  })
})

test('pominiętą przerwę można zaznaczyć przed późniejszą', () => {
  const later = gameBreak('b', 500, 560)
  const missed = { id: 'nowa', startSeconds: 200, endSeconds: null, reason: null }
  expect(toggleBreak(matchWith(later), 200, 'nowa')).toEqual({ value: [later, missed] })
  expect(toggleBreak(matchWith(later, missed), 260, 'x')).toEqual({
    value: [later, { ...missed, endSeconds: 260 }],
  })
})

test('bez zaznaczonych połów podpowiada, żeby je ustawić', () => {
  expect(toggleBreak(createMatch('mecz-1', '2026-12-28'), 200, 'nowa')).toEqual({
    error: expect.stringContaining('Ustaw najpierw'),
  })
})

test('pusty koniec wznawia przerwę, a pusty początek i błędny tekst zostawiają zapisany czas', () => {
  const saved = gameBreak('a', 200, 260)

  expect(readBreakTimes(saved, { start: '', end: '' })).toEqual(gameBreak('a', 200, null))
  expect(readBreakTimes(saved, { start: '3:30', end: '4:4' })).toEqual(gameBreak('a', 210, 260))
})
