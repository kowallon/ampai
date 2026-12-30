import { expect, test } from 'vitest'
import { getReportAttacks } from '../match/attacks'
import { calculateStats } from '../match/statistics'
import { sampleAttack, sampleMatch, sampleShot } from './sampleMatches'
import {
  ALL_RIVALS,
  chooseRival,
  findTeamMatches,
  getRivals,
  getTeamAttacks,
  getTeams,
  getTeamShots,
  type Perspective,
} from './teamData'

// Zieloni: at home 2 shots and 1 attack, away 1 shot and 1 attack, then a match without events.
const homeMatch = sampleMatch('dom', '2026-10-01', 'Zieloni', 'Czerwoni', {
  events: [
    sampleShot('d3', 'away', 400),
    sampleShot('d2', 'home', 300, { result: 'goal' }),
    sampleShot('d1', 'home', 100),
  ],
  attacks: [
    sampleAttack('a1', 'home', 90),
    sampleAttack('a2', 'away', 390),
    sampleAttack('trwa', 'home', 500, { end: null }),
  ],
})
const awayMatch = sampleMatch('wyjazd', '2026-11-01', 'czerwoni ', '  ZIELONI', {
  events: [
    sampleShot('w1', 'away', 200),
    sampleShot('w2', 'home', 210),
    sampleShot('w3', 'home', 220, { result: 'own-goal', playerNumber: null }),
  ],
  attacks: [sampleAttack('a1', 'away', 190), sampleAttack('a3', 'home', 205)],
})
const emptyMatch = sampleMatch('pusty', '2026-12-01', 'Zieloni', ' ')
const otherMatch = sampleMatch('obcy', '2026-12-02', 'Czerwoni', 'Zieloni Kraków', {
  events: [sampleShot('o1', 'home', 100)],
})
const sameNames = sampleMatch('dwa', '2026-12-03', 'Zieloni', 'zieloni', {
  events: [sampleShot('s1', 'home', 100)],
})
const all = [homeMatch, awayMatch, emptyMatch, otherMatch, sameNames]

const shots = (rival: string, perspective: Perspective) =>
  getTeamShots(chooseRival(findTeamMatches(all, 'Zieloni').played, rival), perspective).map(
    ({ key }) => key,
  )
const attacks = (rival: string, perspective: Perspective) =>
  getTeamAttacks(chooseRival(findTeamMatches(all, 'Zieloni').played, rival), perspective).map(
    ({ key }) => key,
  )

test('mecze drużyny są od najnowszego, u siebie i na wyjeździe, a mecz z dwiema takimi samymi nazwami jest pominięty', () => {
  const { played, skipped } = findTeamMatches(all, ' zieloni')

  expect(played.map(({ match, side }) => [match.id, side])).toEqual([
    ['pusty', 'home'],
    ['wyjazd', 'away'],
    ['dom', 'home'],
  ])
  expect(skipped).toBe(1)
})

test('lista drużyn podaje liczbę meczów, które wchodzą do map', () => {
  expect(getTeams(all).map(({ name, count }) => [name.toLowerCase(), count])).toEqual([
    ['czerwoni', 3],
    ['zieloni', 3],
    ['zieloni kraków', 1],
  ])
  expect(getTeams([emptyMatch, sampleMatch('x', '2026-01-01', '', '')])).toHaveLength(1)
})

test('każdy rywal jest raz, a ten bez nazwy na końcu', () => {
  expect(getRivals(findTeamMatches(all, 'Zieloni').played)).toEqual([
    { key: 'czerwoni', name: 'czerwoni' },
    { key: '', name: 'bez nazwy' },
  ])
})

test('strzały i akcje drużyny i rywali nigdy się nie mieszają', () => {
  expect(shots(ALL_RIVALS, 'team')).toEqual(['wyjazd/w1', 'dom/d1', 'dom/d2'])
  expect(shots(ALL_RIVALS, 'rivals')).toEqual(['wyjazd/w2', 'wyjazd/w3', 'dom/d3'])
  // The two matches have attacks with the same id, and the running attack is left out.
  expect(attacks(ALL_RIVALS, 'team')).toEqual(['wyjazd/a1', 'dom/a1'])
  expect(attacks(ALL_RIVALS, 'rivals')).toEqual(['wyjazd/a3', 'dom/a2'])
})

test('wybór rywala bierze wszystkie mecze z nim, także gdy nie ma nazwy', () => {
  expect(shots('czerwoni', 'team')).toEqual(['wyjazd/w1', 'dom/d1', 'dom/d2'])
  expect(shots('', 'team')).toEqual([])
  expect(chooseRival(findTeamMatches(all, 'Zieloni').played, '')).toHaveLength(1)
})

test('jeden mecz daje to samo co jego raport', () => {
  const { played } = findTeamMatches([homeMatch], 'Zieloni')
  const { home, away } = calculateStats(homeMatch).total

  expect(getTeamShots(played, 'team')).toHaveLength(home.shots)
  expect(getTeamShots(played, 'rivals')).toHaveLength(away.shots)
  expect(getTeamAttacks(played, 'team').map(({ attack }) => attack)).toEqual(
    getReportAttacks(homeMatch.attacks, ['home']),
  )
})
