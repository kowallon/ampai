import { expect, test } from 'vitest'
import { changeHalves } from './eventPlaces'
import { setDirection } from './halfTimes'
import {
  createMatch,
  type Assist,
  type DangerousLoss,
  type Match,
  type MatchEvent,
  type SetPiece,
  type Shot,
  type TeamSide,
} from './match'
import { removeEvent } from './matchEvents'
import { calculateStats, getSector } from './statistics'

const base = {
  position: { x: 80, y: 50 },
  note: '',
  source: 'human',
  approved: true,
  highlighted: false,
} as const
const FIRST = 200
const SECOND = 2100

function shot(
  id: string,
  team: TeamSide,
  seconds: number,
  result: Shot['result'],
  playerNumber: number | null,
  changes: Partial<Shot> = {},
): Shot {
  return { ...base, id, type: 'shot', team, seconds, result, playerNumber, setPieceId: null, assist: null, aim: null, aimHeight: null, goalkeeperHand: null, ...changes }
}

function setPiece(
  id: string,
  team: TeamSide,
  seconds: number,
  kind: SetPiece['kind'],
  result: SetPiece['result'],
): SetPiece {
  return { ...base, id, type: 'set-piece', team, seconds, kind, result }
}

function loss(id: string, team: TeamSide, seconds: number, playerNumber: number | null): DangerousLoss {
  return { ...base, id, type: 'dangerous-loss', team, seconds, playerNumber, result: 'goal' }
}

function pass(playerNumber: number | null, x: number, y: number): Assist {
  return { kind: 'pass', playerNumber, position: { x, y } }
}

function testMatch(events: MatchEvent[]): Match {
  const match = createMatch('mecz-1', '2026-12-28')
  Object.assign(match.halves[0], { startSeconds: 100, endSeconds: 1300 })
  Object.assign(match.halves[1], { startSeconds: 2000, endSeconds: 3200 })
  return { ...match, events }
}

/** Counted by hand: home 3 goals (1 + 2), 5 shots (3 + 2); away 1 goal, an own goal, no shots on target. */
const match = testMatch([
  setPiece('rozny-1', 'home', FIRST, 'corner', 'shot'),
  shot('gol-1', 'home', FIRST + 5, 'goal', 7, { setPieceId: 'rozny-1', assist: pass(10, 99, 1) }),
  shot('obrona-1', 'home', FIRST + 60, 'saved', 7),
  shot('blok-1', 'home', FIRST + 90, 'blocked', null),
  setPiece('rozny-2', 'home', FIRST + 120, 'corner', 'lost'),
  loss('strata-1', 'home', FIRST + 150, 10),
  shot('samoboj', 'away', FIRST + 155, 'own-goal', null),
  setPiece('karny', 'home', SECOND, 'penalty', 'shot'),
  shot('gol-2', 'home', SECOND + 5, 'goal', 10, { setPieceId: 'karny', assist: { kind: 'none' } }),
  shot('gol-3', 'home', SECOND + 60, 'goal', 7),
  setPiece('wolny', 'away', SECOND + 90, 'free-kick', 'shot'),
  shot('pudlo', 'away', SECOND + 95, 'missed', 9, { setPieceId: 'wolny' }),
])

test('liczby drużyn zgadzają się z ręcznym liczeniem, razem i w połowach', () => {
  const { total, halves } = calculateStats(match)
  const numbers = (period: typeof total, side: TeamSide) => {
    const { goals, shots, shotsOnTarget, dangerousLosses } = period[side]
    return [goals, shots, shotsOnTarget, dangerousLosses]
  }

  expect(numbers(total, 'home')).toEqual([3, 5, 4, 1])
  expect(numbers(halves[0], 'home')).toEqual([1, 3, 2, 1])
  expect(numbers(halves[1], 'home')).toEqual([2, 2, 2, 0])
  expect(numbers(total, 'away')).toEqual([1, 1, 0, 0])
  expect(numbers(halves[0], 'away')).toEqual([1, 0, 0, 0])
  expect(numbers(halves[1], 'away')).toEqual([0, 1, 0, 0])
})

test('samobój jest golem drużyny, ale nie strzałem, zawodnikiem ani brakującą asystą', () => {
  const { away } = calculateStats(match).halves[0]

  expect(away).toMatchObject({ goals: 1, ownGoalsOfOpponent: 1, shots: 0, players: [] })
  expect(away.assists).toMatchObject({ passes: 0, none: 0, unfilled: 0 })
})

test('stałe fragmenty: liczba, strzały i gole', () => {
  const { total } = calculateStats(match)
  const nothing = { count: 0, shots: 0, goals: 0 }

  expect(total.home.setPieces).toEqual({
    corner: { count: 2, shots: 1, goals: 1 },
    penalty: { count: 1, shots: 1, goals: 1 },
    'free-kick': nothing,
    'kick-in': nothing,
  })
  expect(total.away.setPieces['free-kick']).toEqual({ count: 1, shots: 1, goals: 0 })
})

test('dobitka po tym samym fragmencie nie liczy go drugi raz', () => {
  const { home } = calculateStats(
    testMatch([
      setPiece('rozny', 'home', 200, 'corner', 'shot'),
      shot('a', 'home', 203, 'saved', 7, { setPieceId: 'rozny' }),
      shot('b', 'home', 205, 'goal', 7, { setPieceId: 'rozny' }),
    ]),
  ).total

  expect(home.setPieces.corner).toEqual({ count: 1, shots: 1, goals: 1 })
  expect(home.shots).toBe(2)
})

test('zawodnicy są po kolei według numeru, a nieznany na końcu', () => {
  expect(calculateStats(match).total.home.players).toEqual([
    { number: 7, shots: 3, goals: 2, assists: 0, dangerousLosses: 0 },
    { number: 10, shots: 1, goals: 1, assists: 1, dangerousLosses: 1 },
    { number: null, shots: 1, goals: 0, assists: 0, dangerousLosses: 0 },
  ])
})

test('gole z asystą, bez asysty i nieuzupełnione są liczone osobno', () => {
  const { assists } = calculateStats(match).total.home

  expect(assists).toMatchObject({ passes: 1, none: 1, unfilled: 1 })
  expect(assists.sectors.attack).toEqual({ left: 1, center: 0, right: 0 })
})

test('gol cofnięty po VAR znika z goli razem z asystą', () => {
  const corrected = match.events.map((event) =>
    event.id === 'gol-1' ? { ...(event as Shot), result: 'missed' as const, assist: null } : event,
  )
  for (const events of [corrected, removeEvent(match.events, 'gol-1')]) {
    const { home } = calculateStats({ ...match, events }).total
    expect(home.goals).toBe(2)
    expect(home.assists.passes).toBe(0)
    expect(home.setPieces.corner.goals).toBe(0)
  }
})

test.each([
  [0, 0, 'defence', 'left'],
  [33.3, 33.3, 'defence', 'left'],
  [100 / 3, 100 / 3, 'middle', 'center'],
  [50, 50, 'middle', 'center'],
  [200 / 3, 200 / 3, 'attack', 'right'],
  [66.6, 66.6, 'middle', 'center'],
  [100, 100, 'attack', 'right'],
  [100, 0, 'attack', 'left'],
])('miejsce %d, %d należy do jednego sektora: %s, %s', (x, y, zone, lane) => {
  expect(getSector({ x, y })).toEqual({ zone, lane })
})

test('mecz bez akcji ma same zera', () => {
  const { total } = calculateStats(createMatch('pusty', '2026-12-28'))

  expect(total.home).toMatchObject({ goals: 0, shots: 0, shotsOnTarget: 0, players: [] })
  expect(total.home).toEqual(total.away)
})

test('kierunek ataku w drugiej połowie nie zmienia liczb', () => {
  const turned = changeHalves(match, setDirection(match.halves, 2, 'right'))

  expect(calculateStats(turned).halves[0]).toEqual(calculateStats(match).halves[0])
  expect(calculateStats(turned).total.home.goals).toBe(3)
})

const count = (shots: number, onTarget: number, goals: number) => ({ shots, onTarget, goals })

test('kierunek strzałów zgadza się z ręcznym liczeniem', () => {
  const left = { x: 85, y: 20 }
  const right = { x: 85, y: 80 }
  const { total, halves } = calculateStats(
    testMatch([
      // From the left wing: near post past the right hand, far post on the other side.
      shot('a', 'home', FIRST, 'goal', 7, { position: left, aim: 10, aimHeight: 80, goalkeeperHand: 'right' }),
      shot('b', 'home', FIRST + 40, 'missed', 7, { position: left, aim: 120, aimHeight: 10, goalkeeperHand: 'right' }),
      // From the right wing: the same places are the far and the near post.
      shot('c', 'home', FIRST + 80, 'saved', 7, { position: right, aim: 10, aimHeight: 90, goalkeeperHand: 'left' }),
      shot('d', 'home', SECOND, 'goal', 7, { position: right, aim: 90, aimHeight: 20, goalkeeperHand: 'left' }),
      shot('e', 'home', SECOND + 40, 'saved', 7, { position: right, aim: 50, goalkeeperHand: 'left' }),
      // From the front, with an unknown hand.
      shot('f', 'home', SECOND + 80, 'saved', 7, { aim: 5, aimHeight: 5, goalkeeperHand: 'unknown' }),
      shot('g', 'home', SECOND + 120, 'missed', 7),
      shot('h', 'home', SECOND + 160, 'blocked', 7),
      shot('i', 'home', SECOND + 200, 'own-goal', null),
      shot('j', 'away', SECOND + 240, 'goal', 9, { position: left, aim: 10, goalkeeperHand: 'left' }),
    ]),
  )

  expect(total.home.directions).toEqual({
    posts: { near: count(2, 2, 2), far: count(2, 1, 0), center: count(1, 1, 0), front: count(1, 1, 0) },
    hands: {
      hand: { all: count(2, 2, 2), low: count(1, 1, 1), high: count(1, 1, 1) },
      'no-hand': { all: count(2, 1, 0), low: count(1, 0, 0), high: count(1, 1, 0) },
      // The height of shot e is not filled in.
      center: { all: count(1, 1, 0), low: count(0, 0, 0), high: count(0, 0, 0) },
    },
    withoutAim: 1,
    withoutHand: 2,
    withoutHeight: 2,
  })
  expect(halves[0].home.directions.posts.near).toEqual(count(1, 1, 1))
  expect(total.away.directions.posts.near).toEqual(count(1, 1, 1))
  expect(total.away.directions.hands['no-hand'].all).toEqual(count(1, 1, 1))
})

test('szerokość boiska przesuwa granicę strzału na wprost', () => {
  const match = testMatch([shot('a', 'home', FIRST, 'saved', 7, { position: { x: 85, y: 42 }, aim: 10 })])
  const narrow = { ...match, pitch: { lengthMeters: 55, widthMeters: 25 } }

  // 42% is 3.2 m from the middle of a 40 m wide pitch and 2 m from the middle of a 25 m wide one.
  expect(calculateStats(match).total.home.directions.posts.near.shots).toBe(1)
  expect(calculateStats(narrow).total.home.directions.posts.front.shots).toBe(1)
})
