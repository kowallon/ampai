import { expect, test } from 'vitest'
import { getLinkedIds } from './eventHints'
import { changeHalves } from './eventPlaces'
import { setDirection } from './halfTimes'
import { createMatch, type Match, type MatchEvent } from './match'
import {
  createEvent,
  editEvent,
  findDraftProblem,
  getPlayerNumbers,
  putEvent,
  setDraftTeam,
  setDraftTime,
  sortEvents,
  startDraft,
  type EventDraft,
} from './matchEvents'

/** Halves from 100 to 1300 (home attacks right) and from 2000 to 3200 seconds (left). */
function testMatch(): Match {
  const match = createMatch('mecz-1', '2026-12-28')
  Object.assign(match.halves[0], { startSeconds: 100, endSeconds: 1300 })
  Object.assign(match.halves[1], { startSeconds: 2000, endSeconds: 3200 })
  match.teams.home.players = [{ number: 7, position: null }]
  match.teams.away.players = [{ number: 9, position: null }]
  return match
}

function draftWith(type: MatchEvent['type'], changes: Partial<EventDraft> = {}): EventDraft {
  const started = startDraft(testMatch(), type, 200)
  if ('error' in started) throw new Error(started.error)
  return { ...started.value, ...changes }
}

function created(draft: EventDraft, match = testMatch()): MatchEvent {
  const result = createEvent(match, draft, 'nowe')
  if ('error' in result) throw new Error(result.error)
  return result.value
}

const shot: Partial<EventDraft> = {
  position: { x: 90, y: 20 },
  team: 'home',
  player: 7,
  shotResult: 'saved',
}

test('czas to pełna sekunda, także w ostatniej sekundzie połowy', () => {
  expect(startDraft(testMatch(), 'shot', 1300.9)).toMatchObject({ value: { seconds: 1300 } })
  expect(startDraft(testMatch(), 'shot', 1301)).toHaveProperty('error')
})

test('pełny strzał ma wszystkie pola zdarzenia', () => {
  expect(created(draftWith('shot', shot))).toEqual({
    id: 'nowe',
    type: 'shot',
    seconds: 200,
    team: 'home',
    playerNumber: 7,
    position: { x: 90, y: 20 },
    result: 'saved',
    setPieceId: null,
    assist: null,
    aim: null,
    aimHeight: null,
    goalkeeperHand: null,
    note: '',
    source: 'human',
    approved: true,
    highlighted: false,
  })
})

test('stały fragment ma rodzaj, a nie ma zawodnika', () => {
  const event = created(
    draftWith('set-piece', { ...shot, setPieceKind: 'kick-in', setPieceResult: 'kept' }),
  )

  expect(event).toMatchObject({ type: 'set-piece', kind: 'kick-in', result: 'kept' })
  expect(event).not.toHaveProperty('playerNumber')
})

test('strata z nieznanym zawodnikiem', () => {
  const event = created(draftWith('dangerous-loss', { ...shot, player: 'unknown', lossResult: 'goal' }))

  expect(event).toMatchObject({ type: 'dangerous-loss', playerNumber: null, result: 'goal' })
})

test('miejsce zapisuje się tak, jakby drużyna atakowała w prawo, w obu połowach', () => {
  const place = (seconds: number, team: 'home' | 'away') =>
    created(draftWith('shot', { ...shot, seconds, team, player: 'unknown' })).position

  expect(place(200, 'home')).toEqual({ x: 90, y: 20 })
  expect(place(200, 'away')).toEqual({ x: 10, y: 80 })
  expect(place(2100, 'home')).toEqual({ x: 10, y: 80 })
  expect(place(2100, 'away')).toEqual({ x: 90, y: 20 })
})

test.each<[MatchEvent['type'], string]>([
  ['shot', 'Brakuje: miejsce na boisku, drużyna, zawodnik, wynik.'],
  ['set-piece', 'Brakuje: miejsce na boisku, drużyna, rodzaj, wynik.'],
  ['dangerous-loss', 'Brakuje: miejsce na boisku, drużyna, zawodnik, wynik.'],
])('pusty wpis %s wymienia wszystkie braki', (type, message) => {
  expect(findDraftProblem(testMatch(), draftWith(type))).toBe(message)
  expect(createEvent(testMatch(), draftWith(type), 'nowe')).toEqual({ error: message })
})

test('wynik strzału nie jest wynikiem innego typu', () => {
  const draft = draftWith('dangerous-loss', shot)

  expect(findDraftProblem(testMatch(), draft)).toBe('Brakuje: wynik.')
})

test('zmiana drużyny usuwa numer, ale zostawia „nieznany”', () => {
  const draft = draftWith('shot', shot)

  expect(setDraftTeam(draft, 'home').player).toBe(7)
  expect(setDraftTeam(draft, 'away').player).toBeNull()
  expect(setDraftTeam({ ...draft, player: 'unknown' }, 'away').player).toBe('unknown')
})

test('numer usunięty w trakcie wpisywania trzeba wybrać ponownie', () => {
  const match = testMatch()
  match.teams.home.players = []

  expect(findDraftProblem(match, draftWith('shot', shot))).toBe('Brakuje: zawodnik.')
})

test('przerwa dodana w trakcie wpisywania blokuje zapis', () => {
  const match = testMatch()
  match.breaks = [{ id: 'p', startSeconds: 150, endSeconds: 250, reason: null }]

  expect(findDraftProblem(match, draftWith('shot', shot))).toContain('przerwa od 2:30')
})

test('poprawienie kierunku ataku zostawia akcje w tym samym miejscu ekranu', () => {
  const match = testMatch()
  match.events = [
    created(draftWith('shot', shot)),
    created(draftWith('shot', { ...shot, seconds: 2100, team: 'away', player: 9 })),
  ]
  const changed = changeHalves(match, setDirection(match.halves, 1, 'left'))

  // The same clicks after the correction would be saved as these places.
  expect(changed.events.map(({ position }) => position)).toEqual([
    { x: 10, y: 80 },
    { x: 10, y: 80 },
  ])
  expect(changeHalves(changed, match.halves).events).toEqual(match.events)
})

test('kierunek 2. połowy nie rusza akcji z pierwszej', () => {
  const match = testMatch()
  match.events = [created(draftWith('shot', shot))]

  expect(changeHalves(match, setDirection(match.halves, 2, 'right')).events).toEqual(match.events)
})

test('akcja, która po poprawieniu czasu trafia do innej połowy, zostaje w tym samym miejscu ekranu', () => {
  const match = testMatch()
  const [first, second] = match.halves
  match.halves = [{ ...first, endSeconds: null }, second]
  match.events = [created(draftWith('shot', { ...shot, seconds: 1900 }), match)]
  const changed = changeHalves(match, [match.halves[0], { ...second, startSeconds: 1800 }])

  expect(changed.events[0]?.position).toEqual({ x: 10, y: 80 })
})

const savedEvents: MatchEvent[] = [
  {
    id: 'strzal',
    type: 'shot',
    seconds: 200,
    team: 'away',
    playerNumber: 9,
    position: { x: 80, y: 30 },
    result: 'goal',
    setPieceId: 'rozny',
    assist: { kind: 'pass', playerNumber: 5, position: { x: 95, y: 10 } },
    aim: 15,
    aimHeight: 40,
    goalkeeperHand: 'right',
    note: 'dobitka',
    source: 'ai',
    approved: false,
    highlighted: false,
  },
  {
    id: 'rozny',
    type: 'set-piece',
    seconds: 195,
    team: 'away',
    position: { x: 100, y: 0 },
    kind: 'corner',
    result: 'shot',
    note: '',
    source: 'human',
    approved: true,
    highlighted: false,
  },
  {
    id: 'strata',
    type: 'dangerous-loss',
    seconds: 1300,
    team: 'home',
    playerNumber: null,
    position: { x: 20, y: 60 },
    result: 'nothing',
    note: '',
    source: 'human',
    approved: true,
    highlighted: false,
  },
]

test.each(savedEvents)('otwarcie i zapis bez zmian niczego nie gubi: $id', (event) => {
  const match = { ...testMatch(), events: savedEvents }
  const draft = editEvent(match, event)
  const saved = created(draft, match)

  expect(saved).toEqual(event)
  expect(putEvent(savedEvents, saved, getLinkedIds(match, draft))).toEqual(savedEvents)
})

test('po poprawieniu czasu na drugą połowę miejsce zostaje tam, gdzie było na ekranie', () => {
  const draft = editEvent(testMatch(), savedEvents[0]!)
  const changed = created(setDraftTime(draft, '35:00'))

  expect(draft.position).toEqual({ x: 20, y: 70 })
  expect(draft.assistPosition).toEqual({ x: 5, y: 90 })
  expect(changed).toMatchObject({
    id: 'strzal',
    aim: 15,
    aimHeight: 40,
    goalkeeperHand: 'right',
    seconds: 2100,
    position: { x: 20, y: 70 },
    assist: { position: { x: 5, y: 90 } },
  })
})

test('błędny lub pusty czas blokuje zapis, ale nie zmienia ostatniego poprawnego', () => {
  for (const text of ['3:2', '']) {
    const draft = setDraftTime(editEvent(testMatch(), savedEvents[0]!), text)
    expect(draft).toMatchObject({ timeText: text, seconds: 200 })
    expect(findDraftProblem(testMatch(), draft)).toBe('Popraw czas akcji.')
  }
})

test('nowy czas musi być w grze, a niezmieniony nie przeszkadza w trwającej przerwie', () => {
  const match = testMatch()
  match.breaks = [{ id: 'p', startSeconds: 150, endSeconds: null, reason: null }]
  const draft = editEvent(match, savedEvents[0]!)

  expect(findDraftProblem(match, draft)).toBeNull()
  expect(findDraftProblem(match, setDraftTime(draft, '3:21'))).toContain('Trwa przerwa')
  expect(findDraftProblem(match, setDraftTime(draft, '30:00'))).toContain('żadna połowa')
})

test('numer usunięty z drużyny zostaje do wyboru w zapisanej akcji, ale tylko w tej drużynie', () => {
  const match = testMatch()
  match.teams.away.players = [{ number: 5, position: null }]
  const draft = editEvent(match, savedEvents[0]!)

  expect(getPlayerNumbers(match, draft)).toEqual([5, 9])
  expect(created(draft, match)).toMatchObject({ playerNumber: 9 })
  expect(getPlayerNumbers(match, setDraftTeam(draft, 'home'))).toEqual([7])
})

test('poprawiona akcja zastępuje tylko tę z tym samym identyfikatorem', () => {
  const twin = { ...savedEvents[0]!, id: 'blizniak' }
  const changed = { ...savedEvents[0]!, note: 'po poprawce' }

  expect(putEvent([twin, savedEvents[0]!], changed, [])).toEqual([twin, changed])
  expect(putEvent([twin], changed, [])).toEqual([twin, changed])
})

test('kolejność listy to kolejność nagrania, a w tej samej sekundzie kolejność dodania', () => {
  const twin = { ...savedEvents[0]!, id: 'blizniak' }

  expect(sortEvents([...savedEvents, twin]).map(({ id }) => id)).toEqual([
    'rozny',
    'strzal',
    'blizniak',
    'strata',
  ])
})
