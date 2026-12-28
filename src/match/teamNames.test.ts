import { expect, test } from 'vitest'
import { getTeamNames } from './teamNames'

const match = (home: string, away: string) => ({
  teams: { home: { name: home, players: [] }, away: { name: away, players: [] } },
})

test('każda drużyna jest raz, alfabetycznie, bez pustych nazw', () => {
  expect(getTeamNames([match('Zieloni', 'Łabędzie'), match('Czerwoni', 'Zieloni'), match('', ' ')])).toEqual([
    'Czerwoni',
    'Łabędzie',
    'Zieloni',
  ])
})

test('wielkość liter i spacje nie tworzą drugiej drużyny, a pisownia jest z pierwszego meczu', () => {
  expect(getTeamNames([match('Żółci  Zieloni', ''), match('żółci zieloni ', 'ŻÓŁCI ZIELONI')])).toEqual([
    'Żółci Zieloni',
  ])
})

test('dłuższa nazwa to inna drużyna', () => {
  expect(getTeamNames([match('Czerwoni', 'Czerwoni Kraków')])).toHaveLength(2)
})
