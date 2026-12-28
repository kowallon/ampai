import { expect, test } from 'vitest'
import { parseTime } from '../player/time'
import { createMatch, type Match } from './match'
import { formatMatchMinute, getMatchMinute, getShownHalf } from './matchMinute'

type HalfTimes = [start: string | null, end: string | null]

function matchWith(halfMinutes: number, first: HalfTimes, second: HalfTimes): Match {
  const match = createMatch('mecz-1', '2026-12-28')
  match.halfMinutes = halfMinutes
  ;[first, second].forEach(([start, end], index) => {
    const half = match.halves[index]!
    half.startSeconds = start === null ? null : at(start)
    half.endSeconds = end === null ? null : at(end)
  })
  return match
}

function at(time: string): number {
  const seconds = parseTime(time)
  if (seconds === null) throw new Error(`Zły czas w teście: ${time}`)
  return seconds
}

function minuteAt(match: Match, time: string): string | null {
  const minute = getMatchMinute(match, at(time))
  return minute && formatMatchMinute(minute)
}

// Times compared by hand with the clock shown in a real broadcast.
test.each([
  ['4:35', '00:00', '1'],
  ['14:35', '10:00', '11'],
  ['16:45', '12:10', '13'],
  ['24:35', '20:00', '20+1'],
  ['34:23', '20:00', '21'],
  ['44:23', '30:00', '31'],
  ['53:23', '39:00', '40'],
  ['1:05:23', '51:00', '40+12'],
])('nagranie %s, zegar transmisji %s: minuta %s', (time, _clock, minute) => {
  const match = matchWith(20, ['4:35', '26:00'], ['34:23', '1:06:00'])

  expect(minuteAt(match, time)).toBe(minute)
})

test.each([
  ['10:00', '1'],
  ['10:59', '1'],
  ['11:00', '2'],
  ['34:59', '25'],
  ['35:00', '25+1'],
  ['35:59', '25+1'],
  ['36:00', '25+2'],
  ['50:00', '26'],
  ['1:14:59', '50'],
  ['1:15:00', '50+1'],
])('połowa 25 min, nagranie %s: minuta %s', (time, minute) => {
  const match = matchWith(25, ['10:00', '37:00'], ['50:00', '1:17:00'])

  expect(minuteAt(match, time)).toBe(minute)
})

test.each([
  ['9:59', null],
  ['32:00', '20+3'],
  ['32:01', null],
  ['39:59', null],
  ['1:02:00', '40+3'],
  ['1:02:01', null],
])('granice połów, nagranie %s: minuta %s', (time, minute) => {
  const match = matchWith(20, ['10:00', '32:00'], ['40:00', '1:02:00'])

  expect(minuteAt(match, time)).toBe(minute)
})

test('bez zaznaczonych połów nie ma minuty', () => {
  expect(minuteAt(matchWith(20, [null, null], [null, null]), '10:00')).toBeNull()
})

test('połowa bez zaznaczonego końca trwa najdłużej do początku drugiej', () => {
  const match = matchWith(20, ['10:00', null], ['40:00', '1:02:00'])

  expect(minuteAt(match, '15:00')).toBe('6')
  expect(minuteAt(match, '40:00')).toBe('21')
  expect(minuteAt(match, '1:02:01')).toBeNull()
})

test('dodanie, poprawienie i usunięcie przerwy nie zmienia minuty', () => {
  const match = matchWith(20, ['10:00', '32:00'], ['40:00', '1:02:00'])
  expect(minuteAt(match, '20:00')).toBe('11')

  const gameBreak = {
    id: 'przerwa-1',
    startSeconds: at('15:00'),
    endSeconds: at('16:00'),
    reason: { kind: 'var' as const },
  }
  match.breaks.push(gameBreak)
  expect(minuteAt(match, '20:00')).toBe('11')

  gameBreak.endSeconds = at('18:00')
  expect(minuteAt(match, '20:00')).toBe('11')

  match.breaks = []
  expect(minuteAt(match, '20:00')).toBe('11')
})

test('boisko pokazuje drugą połowę od końca pierwszej', () => {
  const { halves } = matchWith(20, ['4:35', '24:50'], ['34:23', '54:40'])

  expect(getShownHalf(halves, 0)).toBe(1)
  expect(getShownHalf(halves, at('24:50'))).toBe(1)
  expect(getShownHalf(halves, at('24:51'))).toBe(2)
  expect(getShownHalf(halves, at('34:23'))).toBe(2)
  expect(getShownHalf(halves, at('60:00'))).toBe(2)
})

test('boisko zmienia połowę także wtedy, gdy zaznaczono tylko część czasów', () => {
  const unmarked = matchWith(20, [null, null], [null, null])
  expect(getShownHalf(unmarked.halves, at('50:00'))).toBe(1)

  const withoutFirstEnd = matchWith(20, ['4:35', null], ['34:23', null])
  expect(getShownHalf(withoutFirstEnd.halves, at('34:22'))).toBe(1)
  expect(getShownHalf(withoutFirstEnd.halves, at('34:23'))).toBe(2)
})
