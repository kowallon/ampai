import { expect, test } from 'vitest'
import {
  formatNumber,
  formatPlayers,
  parseDate,
  parseGoals,
  parseHalfMinutes,
  parseMeters,
  parsePlayers,
  parseVideo,
} from './matchFields'

const error = { error: expect.any(String) }

test.each([
  ['', null],
  ['0', 0],
  [' 12 ', 12],
])('gole „%s” to %s', (text, value) => {
  expect(parseGoals(text)).toEqual({ value })
})

test.each(['-1', '1,5', '100', 'dwa'])('błędne gole: %s', (text) => {
  expect(parseGoals(text)).toEqual(error)
})

test('długość połowy to pełne minuty większe od zera', () => {
  expect(parseHalfMinutes('25')).toEqual({ value: 25 })
  for (const text of ['', '0', '-20', '22,5', '1e2']) expect(parseHalfMinutes(text)).toEqual(error)
})

test('wymiary przyjmują przecinek i kropkę, a odrzucają zero i tekst', () => {
  expect(parseMeters('57,5')).toEqual({ value: 57.5 })
  expect(parseMeters('57.5')).toEqual({ value: 57.5 })
  for (const text of ['', '0', '0,0', '-60', '60 m']) expect(parseMeters(text)).toEqual(error)
})

test('niepełna data jest odrzucana', () => {
  expect(parseDate('2026-12-28')).toEqual({ value: '2026-12-28' })
  expect(parseDate('')).toEqual(error)
})

test('mecz może nie mieć linku, ale zły link jest odrzucany', () => {
  expect(parseVideo(' ')).toEqual({ value: null })
  expect(parseVideo('https://example.com/film')).toEqual(error)
})

test.each([
  ['', []],
  ['1, 7, 10', [1, 7, 10]],
  ['1 7;10,', [1, 7, 10]],
  ['07', [7]],
])('numery „%s”', (text, numbers) => {
  expect(parsePlayers(text, [])).toEqual({
    value: numbers.map((number) => ({ number, position: null })),
  })
})

test.each([
  ['7, 10, 7', 'Numer 7 powtarza się'],
  ['7, 07', 'Numer 7 powtarza się'],
  ['0', '„0” nie jest numerem'],
  ['100', '„100” nie jest numerem'],
  ['7, Jan', '„Jan” nie jest numerem'],
])('błędne numery „%s”', (text, message) => {
  expect(parsePlayers(text, [])).toEqual({ error: expect.stringContaining(message) })
})

test('zmiana listy numerów zachowuje znane pozycje', () => {
  expect(parsePlayers('1, 7', [{ number: 7, position: 'forward' }])).toEqual({
    value: [
      { number: 1, position: null },
      { number: 7, position: 'forward' },
    ],
  })
})

test('zapisane wartości wracają do pól w tej samej postaci', () => {
  expect(formatPlayers([{ number: 1, position: null }, { number: 7, position: null }])).toBe('1, 7')
  expect(formatNumber(57.5)).toBe('57,5')
  expect(formatNumber(0)).toBe('0')
  expect(formatNumber(null)).toBe('')
})
