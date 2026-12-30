import { expect, test } from 'vitest'
import { createMatch } from './match'
import { describeAttackShot, formatDate, formatMatchTitle, getToday } from './matchLabels'

test('tytuł meczu bez nazw i wyniku jest czytelny', () => {
  expect(formatMatchTitle(createMatch('mecz-1', '2026-12-28'))).toBe('Gospodarze – Goście')
})

test('wynik pojawia się dopiero, gdy znane są obie liczby, także zero', () => {
  const match = createMatch('mecz-1', '2026-12-28')
  match.teams.home.name = 'Czerwoni'
  match.teams.away.name = 'Niebiescy'
  match.score.home = 2
  expect(formatMatchTitle(match)).toBe('Czerwoni – Niebiescy')

  match.score.away = 0
  expect(formatMatchTitle(match)).toBe('Czerwoni – Niebiescy 2:0')
})

test('data jest zapisana po polsku', () => {
  expect(formatDate('2026-01-05')).toBe('05.01.2026')
})

test('dzisiejsza data pochodzi z lokalnego czasu, także tuż po północy', () => {
  expect(getToday(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05')
})

test('strzał kończący akcję ma strzelca, a samobój nie', () => {
  expect(describeAttackShot({ result: 'saved', playerNumber: 9 })).toBe('Strzał: Obroniony, nr 9')
  expect(describeAttackShot({ result: 'goal', playerNumber: null })).toBe('Strzał: Gol, nieznany zawodnik')
  expect(describeAttackShot({ result: 'own-goal', playerNumber: null })).toBe('Samobój rywala')
})
