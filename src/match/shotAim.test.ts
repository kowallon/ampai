import { expect, test } from 'vitest'
import { changeHalves, getScreenAim } from './eventPlaces'
import { setDirection } from './halfTimes'
import { createMatch, type Match, type Shot } from './match'
import {
  createEvent,
  editEvent,
  putEvent,
  rememberAdded,
  setDraftTeam,
  setDraftTime,
  startDraft,
  undoAdded,
  type EventDraft,
} from './matchEvents'
import {
  getAim,
  getAimHeight,
  getAimPosition,
  getGoalkeeperHand,
  getHandSide,
  getHeightLevel,
  getPostSide,
  setDraftAim,
  toAim,
} from './shotAim'

const pitch = { lengthMeters: 60, widthMeters: 40 }

function shot(changes: Partial<Shot> = {}): Shot {
  return {
    id: 'strzal',
    type: 'shot',
    seconds: 200,
    team: 'home',
    playerNumber: null,
    position: { x: 80, y: 20 },
    result: 'saved',
    setPieceId: null,
    assist: null,
    aim: 10,
    aimHeight: 20,
    goalkeeperHand: 'left',
    note: '',
    source: 'human',
    approved: true,
    highlighted: false,
    ...changes,
  }
}

/** Halves from 100 to 1300 (home attacks right) and from 2000 to 3200 seconds (left). */
function testMatch(events: Shot[] = []): Match {
  const match = createMatch('mecz-1', '2026-12-28')
  Object.assign(match.halves[0], { startSeconds: 100, endSeconds: 1300 })
  Object.assign(match.halves[1], { startSeconds: 2000, endSeconds: 3200 })
  return { ...match, events }
}

function newShot(match: Match, changes: Partial<EventDraft> = {}, seconds = 300): EventDraft {
  const started = startDraft(match, 'shot', seconds)
  if ('error' in started) throw new Error(started.error)
  return {
    ...started.value,
    position: { x: 80, y: 20 },
    team: 'home',
    player: 'unknown',
    shotResult: 'saved',
    ...changes,
  }
}

function created(match: Match, draft: EventDraft): Shot {
  const result = createEvent(match, draft, 'nowy')
  if ('error' in result || result.value.type !== 'shot') throw new Error('Nie powstał strzał.')
  return result.value
}

test('kliknięcie w rysunek daje cel: słupki to 0 i 100, a brzegi są obok bramki', () => {
  const area = { left: 10, top: 20, width: 220, height: 145 }

  for (const [x, aim] of [[10, -60], [70, 0], [120, 50], [170, 100], [230, 160]] as const) {
    expect(toAim({ clientX: x, clientY: 20 }, area).aim).toBeCloseTo(aim, 9)
  }
  // From the top: 30% over the crossbar, the goal, and 15% under the ground line.
  for (const [y, height] of [[20, 130], [50, 100], [100, 50], [150, 0], [165, -15]] as const) {
    expect(toAim({ clientX: 10, clientY: y }, area).aimHeight).toBeCloseTo(height, 9)
  }
})

test('gol i strzał obroniony trafiają w światło bramki', () => {
  const match = testMatch()
  const goal = newShot(match, { shotResult: 'goal' })

  expect(setDraftAim(goal, { aim: 110, aimHeight: 120 })).toMatchObject({ aim: 100, aimHeight: 100 })
  expect(setDraftAim(newShot(match), { aim: -5, aimHeight: -5 })).toMatchObject({ aim: 0, aimHeight: 0 })
})

test.each([
  // Inside the goal, also on the posts, the ball must have gone over it.
  [50, 20, 50, 115],
  [0, 100, 0, 115],
  [100, 125, 100, 125],
  // Beside the goal every height is possible.
  [130, 20, 130, 20],
  [-1, -10, -1, 0],
  [-80, 140, -60, 130],
])('niecelny kliknięty w %d, %d zapisuje się jako %d, %d', (aim, aimHeight, savedAim, savedHeight) => {
  const match = testMatch()
  const draft = setDraftAim(newShot(match, { shotResult: 'missed' }), { aim, aimHeight })

  expect(created(match, draft)).toMatchObject({ aim: savedAim, aimHeight: savedHeight })
})

test('zmiana wyniku usuwa tylko to, co do niego nie pasuje', () => {
  const match = testMatch()
  const aimed = (changes: Partial<EventDraft>) => {
    const draft = newShot(match, changes)
    return [getAim(draft), getAimHeight(draft)]
  }

  expect(aimed({ shotResult: 'goal', aim: 130, aimHeight: 20 })).toEqual([null, null])
  expect(aimed({ shotResult: 'goal', aim: 100, aimHeight: 115 })).toEqual([100, null])
  expect(aimed({ shotResult: 'missed', aim: 50, aimHeight: 20 })).toEqual([50, null])
  expect(aimed({ shotResult: 'goal', aim: 50, aimHeight: 100 })).toEqual([50, 100])
  expect(aimed({ shotResult: 'goal', aim: null, aimHeight: 20 })).toEqual([null, null])
})

test('edycja strzału bez wysokości zachowuje cel i niczego nie dopisuje', () => {
  const saved = shot({ aimHeight: null })
  const match = testMatch([saved])

  expect(created(match, editEvent(match, saved))).toEqual(saved)
})

test.each([
  [0, 'low'],
  [49.9, 'low'],
  [50, 'high'],
  [100, 'high'],
  [130, 'high'],
  [null, null],
])('wysokość %s to: %s', (aimHeight, level) => {
  expect(getHeightLevel({ aimHeight })).toBe(level)
})

test('zmiana wyniku na zablokowany albo samobój usuwa cel i rękę', () => {
  const saved = shot()
  const match = testMatch([saved])
  for (const shotResult of ['blocked', 'own-goal'] as const) {
    expect(created(match, { ...editEvent(match, saved), shotResult })).toMatchObject({
      aim: null,
      aimHeight: null,
      goalkeeperHand: null,
    })
  }
})

test('lewy słupek jest na ekranie po lewej ręce strzelca, w obu połowach i dla obu drużyn', () => {
  const match = testMatch()
  const place = (team: 'home' | 'away', seconds: number) =>
    getScreenAim(match, { aim: 0, team, seconds })
  // 2.5 m of 40 m is 6.25%. Attacking right, the left side is at the top; attacking left, at the bottom.
  const right = { x: 100, y: 43.75 }
  const left = { x: 0, y: 56.25 }

  expect(place('home', 300)).toEqual(right)
  expect(place('away', 300)).toEqual(left)
  expect(place('home', 2100)).toEqual(left)
  expect(place('away', 2100)).toEqual(right)
})

test('bramka ma 5 m także na boisku o innej szerokości', () => {
  expect(getAimPosition(100, { lengthMeters: 55, widthMeters: 25 })).toEqual({ x: 100, y: 60 })
})

test('bez drużyny, celu albo poza grą nie ma linii', () => {
  const match = testMatch()

  expect(getScreenAim(match, { aim: 0, team: null, seconds: 300 })).toBeNull()
  expect(getScreenAim(match, { aim: null, team: 'home', seconds: 300 })).toBeNull()
  expect(getScreenAim(match, { aim: 0, team: 'home', seconds: 1500 })).toBeNull()
})

test('poprawienie kierunku ataku, drużyny i czasu nie zmienia celu', () => {
  const saved = shot()
  const match = testMatch([saved])
  expect(changeHalves(match, setDirection(match.halves, 1, 'left')).events).toMatchObject([
    { aim: 10, position: { x: 20, y: 80 } },
  ])
  const edited = { ...setDraftTeam(editEvent(match, saved), 'away'), player: 'unknown' as const }
  expect(created(match, edited).aim).toBe(10)
  expect(created(match, setDraftTime(editEvent(match, saved), '35:00')).aim).toBe(10)
})

test('edycja bez zmian niczego nie gubi, a cofnięcie dodania zostawia inne strzały', () => {
  const saved = shot()
  const match = testMatch([saved])
  expect(created(match, editEvent(match, saved))).toEqual(saved)

  const added = created(match, newShot(match, { aim: 90 }))
  const events = putEvent(match.events, added, [])
  expect(undoAdded(events, rememberAdded(match.events, added))).toEqual([saved])
})

test('rękę podpowiada ostatni wcześniejszy strzał tej samej drużyny', () => {
  const match = testMatch([
    shot({ id: 'c', seconds: 400, goalkeeperHand: 'unknown' }),
    shot({ id: 'a', seconds: 200, goalkeeperHand: 'left' }),
    shot({ id: 'b', seconds: 250, goalkeeperHand: 'right' }),
    shot({ id: 'pusty', seconds: 280, goalkeeperHand: null }),
  ])
  const suggested = (seconds: number) => getGoalkeeperHand(match, newShot(match, {}, seconds))

  expect([150, 220, 300, 2100].map(suggested)).toEqual([null, 'left', 'right', 'unknown'])
  expect(getGoalkeeperHand(match, newShot(match, { team: 'away' }))).toBeNull()
  expect(getGoalkeeperHand(match, newShot(match, { team: null }))).toBeNull()
  expect(created(match, newShot(match)).goalkeeperHand).toBe('right')
})

test('zmiana ręki w jednym strzale nie zmienia innych, a edycja niczego nie dopisuje', () => {
  const first = shot()
  const unfilled = shot({ id: 'pusty', seconds: 280, goalkeeperHand: null })
  const match = testMatch([first, unfilled])
  const added = created(match, newShot(match, { goalkeeperHand: 'right' }))

  expect(putEvent(match.events, added, [])).toEqual([first, unfilled, added])
  expect(added.goalkeeperHand).toBe('right')
  expect(created(match, editEvent(match, unfilled)).goalkeeperHand).toBeNull()
})

test.each([
  // The shooter is on the left wing, where y is small.
  [20, 0, 'near'],
  [20, -40, 'near'],
  [20, 33.3, 'near'],
  [20, 100 / 3, 'center'],
  [20, 200 / 3, 'center'],
  [20, 66.7, 'far'],
  [20, 100, 'far'],
  [80, 0, 'far'],
  [80, 50, 'center'],
  [80, 100, 'near'],
  // The posts are at 43.75% and 56.25% of 40 m.
  [43.7, 0, 'near'],
  [43.75, 0, 'front'],
  [50, 50, 'front'],
  [56.25, 100, 'front'],
  [56.3, 100, 'near'],
])('strzał z y = %d w cel %d: %s', (y, aim, side) => {
  expect(getPostSide({ position: { x: 80, y }, aim }, pitch)).toBe(side)
})

test.each([
  ['right', 10, 'hand'],
  ['right', 90, 'no-hand'],
  ['left', 10, 'no-hand'],
  ['left', 90, 'hand'],
  ['left', 50, 'center'],
  ['right', -30, 'hand'],
  ['unknown', 10, null],
  [null, 10, null],
  ['left', null, null],
] as const)('ręka bramkarza %s i cel %s oczami strzelca: %s', (goalkeeperHand, aim, side) => {
  expect(getHandSide({ goalkeeperHand, aim })).toBe(side)
})

test('bez celu nie ma strony słupka', () => {
  expect(getPostSide(shot({ aim: null }), pitch)).toBeNull()
})
