import { expect, test } from 'vitest'
import { createMatch } from './match'

test('nowy mecz ma podpowiedziane 2 × 20 min i boisko 60 × 40 m', () => {
  const match = createMatch('mecz-1', '2026-12-28')

  expect(match.halves).toHaveLength(2)
  expect(match.halfMinutes).toBe(20)
  expect(match.pitch).toEqual({ lengthMeters: 60, widthMeters: 40 })
})

test('nowy mecz ma numer wersji danych', () => {
  expect(createMatch('mecz-1', '2026-12-28').formatVersion).toBe(6)
})

test('w nowym meczu własną drużyną są gospodarze', () => {
  expect(createMatch('mecz-1', '2026-12-28').ownTeam).toBe('home')
})

test('w drugiej połowie drużyny atakują w przeciwne strony', () => {
  const [first, second] = createMatch('mecz-1', '2026-12-28').halves

  expect(first.homeAttacks).not.toBe(second.homeAttacks)
})

test('zmiana jednego meczu nie zmienia drugiego', () => {
  const changed = createMatch('mecz-1', '2026-12-28')
  const other = createMatch('mecz-2', '2026-12-28')

  changed.halfMinutes = 25
  changed.pitch.lengthMeters = 55
  changed.teams.home.players.push({ number: 7, position: 'forward' })

  expect(other).toEqual(createMatch('mecz-2', '2026-12-28'))
})
