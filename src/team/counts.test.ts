import { expect, test } from 'vitest'
import { formatCount, MATCH_FORMS } from './counts'

test.each([
  [0, '0 meczów'],
  [1, '1 mecz'],
  [2, '2 mecze'],
  [4, '4 mecze'],
  [5, '5 meczów'],
  [12, '12 meczów'],
  [21, '21 meczów'],
  [22, '22 mecze'],
  [112, '112 meczów'],
])('odmienia liczbę meczów: %s', (count, text) => {
  expect(formatCount(count, MATCH_FORMS)).toBe(text)
})
