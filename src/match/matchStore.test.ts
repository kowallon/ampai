import { openDB } from 'idb'
import { afterEach, expect, test, vi } from 'vitest'
import { createMatch, type Match } from './match'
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
      playerNumber: 7,
      result: 'goal',
      setPieceId: null,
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

async function saveInVersion1() {
  const database = await openDB('ampai', 1, {
    upgrade: (created) => {
      created.createObjectStore('matches', { keyPath: 'id' })
    },
  })
  await database.put('matches', matchInVersion1())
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
  await saveInVersion1()
  const upgraded = { ...matchInVersion1(), formatVersion: 2, events: [] }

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
