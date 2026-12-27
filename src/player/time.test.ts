import { expect, test } from 'vitest'
import { formatTime, parseTime } from './time'

test.each([
  [0, '0:00'],
  [5.9, '0:05'],
  [1001, '16:41'],
  [3599, '59:59'],
  [3600, '1:00:00'],
  [3930, '1:05:30'],
  [-3, '0:00'],
  [Number.NaN, '0:00'],
])('formatTime(%s) = %s', (seconds, text) => {
  expect(formatTime(seconds)).toBe(text)
})

test.each([
  ['16:41', 1001],
  [' 0:05 ', 5],
  ['75:30', 4530],
  ['1:05:30', 3930],
])('parseTime(%s) = %s', (text, seconds) => {
  expect(parseTime(text)).toBe(seconds)
})

test.each(['', '16', '16:4', '16:60', '1:60:00', '1:5:30', '-1:00', 'abc', '1:00:00:00'])(
  'parseTime odrzuca "%s"',
  (text) => {
    expect(parseTime(text)).toBeNull()
  },
)
