import { expect, test } from 'vitest'
import { formatHalfTimes, readHalfTimes, setDirection } from './halfTimes'
import { createMatch, type Half } from './match'
import { describeMatchTime } from './matchLabels'

const half: Half = { startSeconds: 275, endSeconds: 3923, homeAttacks: 'right' }

test('czasy połowy zamieniają się na tekst i z powrotem', () => {
  const texts = formatHalfTimes(half)
  expect(texts).toEqual({ start: '4:35', end: '1:05:23' })
  expect(readHalfTimes(half, texts)).toEqual(half)
})

test('puste pole usuwa czas, a błędny tekst zostawia zapisany', () => {
  expect(readHalfTimes(half, { start: '4:3', end: ' ' })).toEqual({ ...half, endSeconds: null })
})

test('kierunek 1. połowy podpowiada przeciwny w drugiej, a 2. połowa nie zmienia pierwszej', () => {
  const start = createMatch('mecz-1', '2026-12-28').halves
  const left = setDirection(start, 1, 'left')
  expect(left.map(({ homeAttacks }) => homeAttacks)).toEqual(['left', 'right'])

  const same = setDirection(left, 2, 'left')
  expect(same.map(({ homeAttacks }) => homeAttacks)).toEqual(['left', 'left'])
})

test.each([
  [274, 'poza grą'],
  [275, '1. połowa, minuta 1'],
  [1475, '1. połowa, minuta 20+1'],
  [1500, '1. połowa, minuta 20+1'],
  [1501, 'poza grą'],
  [2063, '2. połowa, minuta 21'],
])('sekunda %i to „%s”', (seconds, text) => {
  const match = createMatch('mecz-1', '2026-12-28')
  match.halves[0] = { ...half, endSeconds: 1500 }
  match.halves[1].startSeconds = 2063
  expect(describeMatchTime(match, seconds)).toBe(text)
})
