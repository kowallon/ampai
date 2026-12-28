import { expect, test } from 'vitest'
import { getAssistKind, getAssistNumbers, getAssistPosition, pickPlace } from './assists'
import { setDraftLink } from './eventHints'
import { changeHalves } from './eventPlaces'
import { setDirection } from './halfTimes'
import { createMatch, type Match, type SetPiece, type Shot } from './match'
import {
  createEvent,
  editEvent,
  findDraftProblem,
  putEvent,
  rememberAdded,
  setDraftTeam,
  startDraft,
  undoAdded,
  type EventDraft,
} from './matchEvents'

const goal: Shot = {
  id: 'gol',
  type: 'shot',
  seconds: 205,
  team: 'home',
  playerNumber: 7,
  position: { x: 90, y: 20 },
  result: 'goal',
  setPieceId: null,
  assist: { kind: 'pass', playerNumber: 10, position: { x: 60, y: 70 } },
  aim: null,
  aimHeight: null,
  goalkeeperHand: null,
  note: '',
  source: 'human',
  approved: true,
  highlighted: false,
}

/** Halves from 100 to 1300 (home attacks right) and from 2000 to 3200 seconds (left). */
function testMatch(events: Match['events'] = []): Match {
  const match = createMatch('mecz-1', '2026-12-28')
  Object.assign(match.halves[0], { startSeconds: 100, endSeconds: 1300 })
  Object.assign(match.halves[1], { startSeconds: 2000, endSeconds: 3200 })
  match.teams.home.players = [7, 10].map((number) => ({ number, position: null }))
  match.teams.away.players = [{ number: 9, position: null }]
  return { ...match, events }
}

function setPiece(kind: SetPiece['kind'], seconds = 200): SetPiece {
  const { team, note, source, approved } = goal
  const position = { x: 100, y: 0 }
  return { id: 'fragment', type: 'set-piece', seconds, team, note, source, approved, highlighted: false, position, kind, result: 'kept' }
}

/** A new goal of the home team, without an answer about the assist. */
function newGoal(match: Match, seconds = 205): EventDraft {
  const started = startDraft(match, 'shot', seconds)
  if ('error' in started) throw new Error(started.error)
  const place = { x: 90, y: 20 }
  return { ...pickPlace(started.value, place), team: 'home', player: 7, shotResult: 'goal' }
}

function created(match: Match, draft: EventDraft): Shot {
  const event = createEvent(match, draft, 'nowe')
  if ('error' in event) throw new Error(event.error)
  if (event.value.type !== 'shot') throw new Error('to nie strzał')
  return event.value
}

test('nowy gol wymaga odpowiedzi, a inny wynik nie', () => {
  const match = testMatch()

  expect(findDraftProblem(match, newGoal(match))).toBe('Brakuje: asysta.')
  expect(findDraftProblem(match, { ...newGoal(match), shotResult: 'saved' })).toBeNull()
})

test('nieznany podający to nie to samo co brak asysty i brak odpowiedzi', () => {
  const match = testMatch()
  const pass = pickPlace({ ...newGoal(match), assistKind: 'pass', assistPlayer: 'unknown' }, { x: 1, y: 2 })

  expect(created(match, pass).assist).toEqual({
    kind: 'pass',
    playerNumber: null,
    position: { x: 1, y: 2 },
  })
  expect(created(match, { ...newGoal(match), assistKind: 'none' }).assist).toEqual({ kind: 'none' })
})

test('bez miejsca strzału pierwsze kliknięcie zaznacza strzał, a drugie podanie', () => {
  const draft: EventDraft = {
    ...newGoal(testMatch()),
    position: null,
    pickTarget: 'event',
    assistKind: 'pass',
  }
  const first = pickPlace(draft, { x: 80, y: 40 })

  expect(first).toMatchObject({ position: { x: 80, y: 40 }, assistPosition: null })
  expect(pickPlace(first, { x: 50, y: 50 })).toMatchObject({
    position: { x: 80, y: 40 },
    assistPosition: { x: 50, y: 50 },
  })
})

test.each(['saved', 'missed', 'blocked'] as const)('wynik %s usuwa asystę', (shotResult) => {
  const match = testMatch([goal])

  expect(created(match, { ...editEvent(match, goal), shotResult }).assist).toBeNull()
})

test('po karnym „Bez asysty” zaznacza się samo, ale można to zmienić', () => {
  const match = testMatch([setPiece('penalty')])
  const unlinked = newGoal(match)
  expect(getAssistKind(match, unlinked)).toBeNull()

  const linked = setDraftLink(unlinked, 'fragment', true)
  expect(created(match, linked).assist).toEqual({ kind: 'none' })
  expect(getAssistKind(match, { ...linked, assistKind: 'pass' })).toBe('pass')
})

test('miejsce podania podpowiada się z rożnego, także w połowie z atakiem w lewo', () => {
  const match = testMatch([setPiece('corner', 2100)])
  const asked: EventDraft = {
    ...newGoal(match, 2105),
    assistKind: 'pass',
    assistPlayer: 10,
  }
  expect(getAssistPosition(match, asked)).toBeNull()

  const linked = setDraftLink(asked, 'fragment', true)
  expect(getAssistPosition(match, linked)).toEqual({ x: 0, y: 100 })
  expect(created(match, linked).assist).toMatchObject({ position: { x: 100, y: 0 } })
  expect(created(match, pickPlace(linked, { x: 30, y: 40 })).assist).toMatchObject({
    position: { x: 70, y: 60 },
  })
  expect(getAssistPosition(match, setDraftLink(linked, 'fragment', false))).toBeNull()
})

test('poprawienie kierunku ataku i drużyny obraca oba miejsca', () => {
  const match = testMatch([goal])
  const turned = { position: { x: 10, y: 80 }, assist: { position: { x: 40, y: 30 } } }

  const changed = changeHalves(match, setDirection(match.halves, 1, 'left'))
  expect(changed.events).toMatchObject([turned])
  expect(changeHalves(changed, match.halves).events).toEqual([goal])

  const away = { ...setDraftTeam(editEvent(match, goal), 'away'), player: 9 }
  expect(findDraftProblem(match, away)).toBe('Brakuje: podający.')
  expect(created(match, { ...away, assistPlayer: 'unknown' as const })).toMatchObject(turned)
})

test('gol, który po poprawieniu czasu połowy jest w innej połowie, trzyma oba miejsca na ekranie', () => {
  const match = testMatch([{ ...goal, seconds: 1900 }])
  const [first, second] = match.halves
  const before: Match = { ...match, halves: [{ ...first, endSeconds: null }, second] }
  const after = changeHalves(before, [before.halves[0], { ...second, startSeconds: 1800 }])

  expect(after.events).toMatchObject([
    { position: { x: 10, y: 80 }, assist: { position: { x: 40, y: 30 } } },
  ])
})

test('strzelca nie można wybrać jako podającego, a usunięty numer zostaje', () => {
  const match = testMatch([goal])
  const draft = editEvent(match, goal)
  expect(getAssistNumbers(match, draft)).toEqual([10])
  expect(findDraftProblem(match, { ...draft, player: 10 })).toBe('Brakuje: podający.')

  match.teams.home.players = [{ number: 7, position: null }]
  expect(getAssistNumbers(match, draft)).toEqual([10])
  expect(created(match, draft)).toEqual(goal)
})

test('tylko gol zapisany jako nieuzupełniony może taki zostać', () => {
  const old: Shot = { ...goal, assist: null }
  const saved: Shot = { ...old, result: 'saved' }
  const match = testMatch([old])

  expect(created(match, editEvent(match, old))).toEqual(old)
  expect(findDraftProblem(match, { ...editEvent(match, saved), shotResult: 'goal' })).toBe(
    'Brakuje: asysta.',
  )
})

test('Z usuwa gol razem z asystą i nie rusza innych akcji', () => {
  const added: Shot = { ...goal, id: 'nowe' }
  const events = putEvent([goal], added, [])

  expect(undoAdded(events, rememberAdded([goal], added))).toEqual([goal])
})
