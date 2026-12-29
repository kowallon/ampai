import { openDB } from 'idb'
import { afterEach, expect, test, vi } from 'vitest'
import { createMatch, type Match, type Shot } from './match'
import { canSaveMatches, deleteMatch, listMatches, loadMatch, saveMatch } from './matchStore'

afterEach(() => {
  vi.restoreAllMocks()
})

function fullMatch(): Match {
  const match = createMatch('mecz-1', '2026-12-28')
  match.video = { videoId: 'abc_DEF-123', startSeconds: 275 }
  match.teams.home = { name: 'Czerwoni', players: [{ number: 7, position: 'forward' }] }
  match.score = { home: 2, away: 0 }
  match.halves[0].startSeconds = 275
  match.breaks = [{ id: 'przerwa-1', startSeconds: 400, endSeconds: null, reason: null }]
  match.events = [
    {
      id: 'strzal-1',
      type: 'shot',
      seconds: 350,
      team: 'home',
      position: { x: 85, y: 40 },
      note: '',
      source: 'human',
      approved: true,
      highlighted: false,
      playerNumber: 7,
      result: 'goal',
      setPieceId: null,
      assist: { kind: 'pass', playerNumber: null, position: { x: 60, y: 10 } },
      aim: 30,
      aimHeight: 80,
      goalkeeperHand: 'unknown',
    },
  ]
  return match
}

/** A match exactly as the app saved it before events existed. */
function matchInVersion1() {
  return {
    formatVersion: 1 as const,
    id: 'stary-mecz',
    video: { videoId: 'abc_DEF-123', startSeconds: 275 },
    date: '2026-12-20',
    competition: 'Liga',
    teams: {
      home: { name: 'Czerwoni', players: [{ number: 7, position: null }] },
      away: { name: 'Niebiescy', players: [] },
    },
    score: { home: 2, away: 0 },
    halfMinutes: 25,
    pitch: { lengthMeters: 55, widthMeters: 38.5 },
    halves: [
      { startSeconds: 275, endSeconds: 1800, homeAttacks: 'left' as const },
      { startSeconds: 2063, endSeconds: null, homeAttacks: 'right' as const },
    ] satisfies Match['halves'],
    breaks: [{ id: 'przerwa-1', startSeconds: 400, endSeconds: 450, reason: null }],
    coachNotes: 'Dobry początek',
  }
}

/** A match exactly as the app saved it before assists existed. */
function matchInVersion2() {
  const base = { team: 'home' as const, note: 'x', source: 'human' as const, approved: true }
  return {
    ...matchInVersion1(),
    formatVersion: 2 as const,
    events: [
      {
        ...base,
        id: 'rozny',
        type: 'set-piece' as const,
        seconds: 345,
        position: { x: 100, y: 0 },
        kind: 'corner' as const,
        result: 'shot' as const,
      },
      {
        ...base,
        id: 'gol',
        type: 'shot' as const,
        seconds: 350,
        position: { x: 85, y: 40 },
        playerNumber: 7,
        result: 'goal' as const,
        setPieceId: 'rozny',
      },
      {
        ...base,
        id: 'strata',
        type: 'dangerous-loss' as const,
        seconds: 500,
        position: { x: 20, y: 40 },
        playerNumber: null,
        result: 'nothing' as const,
      },
    ],
  }
}

async function saveOld(match: object) {
  const database = await openDB('ampai', 1, {
    upgrade: (created) => {
      created.createObjectStore('matches', { keyPath: 'id' })
    },
  })
  await database.put('matches', match)
  database.close()
}

function failWrites() {
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
    throw new DOMException('Brak miejsca', 'QuotaExceededError')
  })
}

test('odczytany mecz jest taki sam jak zapisany', async () => {
  await saveMatch(fullMatch())

  expect(await loadMatch('mecz-1')).toEqual(fullMatch())
})

test('mecz w wersji 1 otwiera się z pustą listą zdarzeń i niczego nie traci', async () => {
  await saveOld(matchInVersion1())
  const upgraded = { ...matchInVersion1(), formatVersion: 7, ownTeam: 'home', events: [], attacks: [] }

  expect(await loadMatch('stary-mecz')).toEqual(upgraded)
  expect(await listMatches()).toEqual([upgraded])
})

test('mecz w wersji 2 zachowuje akcje, a jego gole mają nieuzupełnioną asystę', async () => {
  await saveOld(matchInVersion2())
  const old = matchInVersion2()
  const [corner, goal, loss] = old.events
  const upgraded = {
    ...old,
    formatVersion: 7,
    attacks: [],
    ownTeam: 'home',
    events: [
      { ...corner, highlighted: false },
      { ...goal, assist: null, highlighted: false, aim: null, aimHeight: null, goalkeeperHand: null },
      { ...loss, highlighted: false },
    ],
  }

  expect(await loadMatch('stary-mecz')).toEqual(upgraded)
  expect(await listMatches()).toEqual([upgraded])
})

test('nieznany mecz nie jest błędem', async () => {
  expect(await loadMatch('nie-ma')).toBeUndefined()
})

test('ponowny zapis poprawia mecz, zamiast dodawać drugi', async () => {
  const match = fullMatch()
  await saveMatch(match)
  await saveMatch({ ...match, competition: 'Liga' })

  expect(await listMatches()).toEqual([{ ...match, competition: 'Liga' }])
})

test('przy szybkich zapisach zostaje ostatni', async () => {
  const match = fullMatch()
  await Promise.all(
    ['L', 'Li', 'Lig', 'Liga'].map((competition) => saveMatch({ ...match, competition })),
  )

  expect((await loadMatch('mecz-1'))?.competition).toBe('Liga')
})

test('lista zaczyna się od najnowszego meczu', async () => {
  await saveMatch(createMatch('a', '2026-11-30'))
  await saveMatch(createMatch('b', '2026-12-28'))
  await saveMatch(createMatch('c', '2025-12-31'))

  expect((await listMatches()).map((match) => match.id)).toEqual(['b', 'a', 'c'])
})

test('usuwa tylko wskazany mecz', async () => {
  await saveMatch(createMatch('a', '2026-12-28'))
  await saveMatch(createMatch('b', '2026-12-28'))
  await deleteMatch('a')

  expect((await listMatches()).map((match) => match.id)).toEqual(['b'])
})

test('nieudany zapis zgłasza błąd i zostawia poprzednią wersję meczu', async () => {
  const match = fullMatch()
  await saveMatch(match)
  failWrites()

  await expect(saveMatch({ ...match, competition: 'Liga' })).rejects.toThrow('Brak miejsca')
  expect(await loadMatch('mecz-1')).toEqual(match)
})

test('próbny zapis się udaje i nie zostawia śladu', async () => {
  await saveMatch(fullMatch())

  expect(await canSaveMatches()).toBe(true)
  expect(await listMatches()).toEqual([fullMatch()])
})

test('próbny zapis wykrywa brak miejsca', async () => {
  failWrites()

  expect(await canSaveMatches()).toBe(false)
})

test('próbny zapis wykrywa zablokowaną pamięć', async () => {
  vi.spyOn(indexedDB, 'open').mockImplementation(() => {
    throw new DOMException('Zablokowane', 'SecurityError')
  })

  expect(await canSaveMatches()).toBe(false)
})

test('mecz w wersji 3 zachowuje asysty, a akcje nie mają gwiazdki', async () => {
  const { formatVersion: _, ownTeam: _ownTeam, attacks: _attacks, events, ...old } = fullMatch()
  const { highlighted: _highlighted, aim: _aim, aimHeight: _height, goalkeeperHand: _hand, ...oldGoal } = events[0] as Shot
  await saveOld({ ...old, formatVersion: 3, events: [oldGoal] })

  expect(await loadMatch('mecz-1')).toEqual({
    ...fullMatch(),
    events: [{ ...events[0], aim: null, aimHeight: null, goalkeeperHand: null }],
  })
})

test('mecz w wersji 4 zachowuje gwiazdki, a jego strzały mają nieuzupełniony cel i rękę', async () => {
  const [corner, goal, loss] = matchInVersion2().events
  const old = {
    ...matchInVersion1(),
    formatVersion: 4,
    events: [
      { ...corner, highlighted: true },
      { ...goal, assist: { kind: 'none' }, highlighted: true },
      { ...loss, highlighted: false },
    ],
  }
  await saveOld(old)
  const upgraded = {
    ...old,
    formatVersion: 7,
    attacks: [],
    ownTeam: 'home',
    events: [old.events[0], { ...old.events[1], aim: null, aimHeight: null, goalkeeperHand: null }, old.events[2]],
  }

  expect(await loadMatch('stary-mecz')).toEqual(upgraded)
  expect(await listMatches()).toEqual([upgraded])
})

test('mecz w wersji 5 zachowuje własną drużynę, cel i rękę, a wysokość jest nieuzupełniona', async () => {
  const { events, attacks: _attacks, ...old } = { ...fullMatch(), ownTeam: 'away' as const }
  const { aimHeight: _height, ...oldGoal } = events[0] as Shot
  await saveOld({ ...old, formatVersion: 5, events: [oldGoal] })

  expect(await loadMatch('mecz-1')).toEqual({
    ...old,
    formatVersion: 7,
    attacks: [],
    events: [{ ...oldGoal, aimHeight: null }],
  })
})

test('mecz w wersji 6 zachowuje wszystko i dostaje pustą listę kluczowych akcji', async () => {
  const { attacks: _attacks, ...old } = fullMatch()
  await saveOld({ ...old, formatVersion: 6 })

  expect(await loadMatch('mecz-1')).toEqual(fullMatch())
})
