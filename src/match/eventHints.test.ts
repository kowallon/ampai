import { expect, test } from 'vitest'
import { findSimilarEvents, getLinkedIds, getLinkOptions, setDraftLink } from './eventHints'
import { createMatch, type Match, type MatchEvent, type SetPiece, type Shot } from './match'
import {
  createEvent,
  editEvent,
  putEvent,
  rememberAdded,
  removeEvent,
  setDraftTime,
  undoAdded,
  type EventDraft,
} from './matchEvents'

const base = {
  team: 'home',
  position: { x: 50, y: 50 },
  note: '',
  source: 'human',
  approved: true,
  highlighted: false,
} as const

const shotAt = (seconds: number, changes: Partial<Shot> = {}): Shot => ({
  ...base,
  id: `strzal-${seconds}`,
  type: 'shot',
  seconds,
  playerNumber: null,
  result: 'goal',
  setPieceId: null,
  assist: { kind: 'none' },
  aim: null,
  aimHeight: null,
  goalkeeperHand: null,
  ...changes,
})

const setPieceAt = (seconds: number, changes: Partial<SetPiece> = {}): SetPiece => ({
  ...base,
  id: `fragment-${seconds}`,
  type: 'set-piece',
  seconds,
  kind: 'corner',
  result: 'kept',
  ...changes,
})

/** Halves from 100 to 1300 and from 1305 to 2500 seconds. */
function matchWith(events: MatchEvent[], changes: Partial<Match> = {}): Match {
  const match = createMatch('mecz-1', '2026-12-28')
  Object.assign(match.halves[0], { startSeconds: 100, endSeconds: 1300 })
  Object.assign(match.halves[1], { startSeconds: 1305, endSeconds: 2500 })
  return { ...match, events, ...changes }
}

/** A draft of a new event with the same content. */
const draftOf = (match: Match, event: MatchEvent): EventDraft => ({
  ...editEvent(match, event),
  original: null,
  linkedIds: [],
})

const optionIds = (match: Match, draft: EventDraft) => getLinkOptions(match, draft).map(({ id }) => id)

function save(match: Match, draft: EventDraft): Match {
  const event = createEvent(match, draft, 'nowe')
  if ('error' in event) throw new Error(event.error)
  return { ...match, events: putEvent(match.events, event.value, getLinkedIds(match, draft)) }
}

/** Whether a link is suggested; it must be the same whichever of the two events is added later. */
function isSuggested(setPiece: SetPiece, shot: Shot, changes: Partial<Match> = {}): boolean {
  const withSetPiece = matchWith([setPiece], changes)
  const withShot = matchWith([shot], changes)
  const forShot = optionIds(withSetPiece, draftOf(withSetPiece, shot)).length === 1
  const forSetPiece = optionIds(withShot, draftOf(withShot, setPiece)).length === 1
  expect(forSetPiece).toBe(forShot)
  return forShot
}

test.each([
  [0, true],
  [10, true],
  [11, false],
  [-1, false],
])('strzał %i s po stałym fragmencie: propozycja %s', (delay, expected) => {
  expect(isSuggested(setPieceAt(200), shotAt(200 + delay))).toBe(expected)
})

test('inna drużyna ani inna połowa nie daje propozycji', () => {
  expect(isSuggested(setPieceAt(200), shotAt(205, { team: 'away' }))).toBe(false)
  expect(isSuggested(setPieceAt(1300), shotAt(1306))).toBe(false)
})

test('stały fragment sprzed przerwy nie łączy się ze strzałem po niej', () => {
  const pause = (startSeconds: number, endSeconds: number | null) => ({
    breaks: [{ id: 'p', startSeconds, endSeconds, reason: null }],
  })

  expect(isSuggested(setPieceAt(200), shotAt(208), pause(202, 206))).toBe(false)
  // The edges of a break are still in play.
  expect(isSuggested(setPieceAt(200), shotAt(206), pause(200, 206))).toBe(false)
  expect(isSuggested(setPieceAt(200), shotAt(208), pause(202, null))).toBe(false)
  expect(isSuggested(setPieceAt(200), shotAt(202), pause(202, 206))).toBe(true)
  expect(isSuggested(setPieceAt(206), shotAt(208), pause(202, 206))).toBe(true)
})

test('strzał łączy się z ostatnim stałym fragmentem przed nim, w każdej kolejności wpisywania', () => {
  const match = matchWith([setPieceAt(200), setPieceAt(204)])
  expect(optionIds(match, draftOf(match, shotAt(207)))).toEqual(['fragment-204'])

  const later = matchWith([setPieceAt(204), shotAt(207)])
  expect(optionIds(later, draftOf(later, setPieceAt(200)))).toEqual([])
})

test('strzał połączony z innym stałym fragmentem nie jest proponowany', () => {
  const match = matchWith([shotAt(207, { setPieceId: 'fragment-204' }), setPieceAt(204)])

  expect(optionIds(match, draftOf(match, setPieceAt(206)))).toEqual([])
})

test('bez potwierdzenia nic się nie łączy', () => {
  const match = matchWith([setPieceAt(200)])

  expect(save(match, draftOf(match, shotAt(205))).events).toEqual([
    setPieceAt(200),
    shotAt(205, { id: 'nowe' }),
  ])
})

test('potwierdzone połączenie ustawia wynik stałego fragmentu, także gdy strzał był pierwszy', () => {
  const first = matchWith([setPieceAt(200)])
  const shotDraft = setDraftLink(draftOf(first, shotAt(205)), 'fragment-200', true)
  expect(save(first, shotDraft).events).toEqual([
    setPieceAt(200, { result: 'shot' }),
    shotAt(205, { id: 'nowe', setPieceId: 'fragment-200' }),
  ])

  const second = matchWith([shotAt(205), shotAt(207)])
  let draft = draftOf(second, setPieceAt(200))
  draft = setDraftLink(draft, 'strzal-205', true)
  draft = setDraftLink(draft, 'strzal-207', true)
  expect(save(second, draft).events).toEqual([
    shotAt(205, { setPieceId: 'nowe' }),
    shotAt(207, { setPieceId: 'nowe' }),
    setPieceAt(200, { id: 'nowe', result: 'shot' }),
  ])
})

const linked = [setPieceAt(200, { result: 'shot' }), shotAt(205, { setPieceId: 'fragment-200' })]

test('zapisane połączenie można usunąć z obu stron, a wynik stałego fragmentu zostaje', () => {
  const match = matchWith(linked)
  const expected = [linked[0], shotAt(205)]

  const shotDraft = setDraftLink(editEvent(match, linked[1]!), 'fragment-200', false)
  expect(save(match, shotDraft).events).toEqual(expected)
  const setPieceDraft = setDraftLink(editEvent(match, linked[0]!), 'strzal-205', false)
  expect(save(match, setPieceDraft).events).toEqual(expected)
})

test('poprawka czasu zostawia potwierdzone połączenie, dopóki strzał jest po stałym fragmencie', () => {
  const match = matchWith(linked)
  const draft = editEvent(match, linked[1]!)

  expect(save(match, setDraftTime(draft, '3:40')).events[1]).toMatchObject({
    seconds: 220,
    setPieceId: 'fragment-200',
  })
  expect(save(match, setDraftTime(draft, '3:10')).events[1]).toMatchObject({ setPieceId: null })
})

test('usunięcie stałego fragmentu albo zmiana jego typu usuwa połączenie, ale nie strzał', () => {
  expect(removeEvent(linked, 'fragment-200')).toEqual([shotAt(205)])

  const match = matchWith(linked)
  const draft: EventDraft = {
    ...editEvent(match, linked[0]!),
    type: 'dangerous-loss',
    player: 'unknown',
    lossResult: 'nothing',
  }
  expect(save(match, draft).events[1]).toEqual(shotAt(205))
})

test('cofnięcie połączonego strzału przywraca wynik stałego fragmentu', () => {
  const before = [setPieceAt(200)]
  const shot = shotAt(205, { setPieceId: 'fragment-200' })
  const added = rememberAdded(before, shot)
  const after = putEvent(before, shot, ['fragment-200'])
  expect(after[0]).toMatchObject({ result: 'shot' })
  expect(undoAdded(after, added)).toEqual(before)

  // A second shot still needs the result.
  const rebound = shotAt(207, { setPieceId: 'fragment-200' })
  expect(undoAdded([...after, rebound], added)).toEqual([
    setPieceAt(200, { result: 'shot' }),
    rebound,
  ])
})

test.each([
  [30, 1],
  [-30, 1],
  [31, 0],
  [-31, 0],
])('strzał tej samej drużyny w odstępie %i s: podobnych %i', (gap, count) => {
  const match = matchWith([shotAt(500)])

  expect(findSimilarEvents(match, draftOf(match, shotAt(500 + gap)))).toHaveLength(count)
})

test('podobne akcje mają ten sam typ, drużynę i rodzaj, a poprawiana nie jest podobna do siebie', () => {
  const match = matchWith([shotAt(500), setPieceAt(500)])
  const count = (event: MatchEvent) => findSimilarEvents(match, draftOf(match, event)).length

  expect(count(shotAt(510, { team: 'away' }))).toBe(0)
  expect(count(setPieceAt(510))).toBe(1)
  expect(count(setPieceAt(510, { kind: 'free-kick' }))).toBe(0)
  expect(findSimilarEvents(match, editEvent(match, match.events[0]!))).toEqual([])
})
