import { expect, test } from 'vitest'
import {
  ALL_EVENTS,
  changeFilter,
  filterEvents,
  getFilterPlayers,
  isFiltering,
  type EventFilter,
} from './eventFilter'
import { createMatch, type DangerousLoss, type MatchEvent, type SetPiece, type Shot } from './match'

const base = {
  position: { x: 50, y: 50 },
  note: '',
  source: 'human',
  approved: true,
  highlighted: false,
} as const

function shot(id: string, seconds: number, changes: Partial<Shot>): Shot {
  return {
    ...base,
    id,
    seconds,
    type: 'shot',
    team: 'home',
    playerNumber: null,
    result: 'goal',
    setPieceId: null,
    assist: null,
    aim: null,
    aimHeight: null,
    goalkeeperHand: null,
    ...changes,
  }
}
const setPiece = (id: string, seconds: number, changes: Partial<SetPiece>): SetPiece => ({
  ...base,
  id,
  seconds,
  type: 'set-piece',
  team: 'home',
  kind: 'corner',
  result: 'shot',
  ...changes,
})
const loss = (id: string, seconds: number, changes: Partial<DangerousLoss>): DangerousLoss => ({
  ...base,
  id,
  seconds,
  type: 'dangerous-loss',
  team: 'home',
  playerNumber: null,
  result: 'shot',
  ...changes,
})

const events: MatchEvent[] = [
  shot('gol7', 100, { playerNumber: 7 }),
  shot('obrona7', 2000, { playerNumber: 7, result: 'saved' }),
  shot('gol-gosci7', 1300, { playerNumber: 7, team: 'away' }),
  shot('gol-nieznany', 1000, {}),
  shot('samoboj', 2100, { result: 'own-goal' }),
  setPiece('rozny', 90, {}),
  setPiece('aut-gosci', 2200, { team: 'away', kind: 'kick-in', result: 'lost' }),
  loss('strata10', 1299, { playerNumber: 10 }),
  loss('strata-gosci', 2300, { team: 'away', result: 'goal' }),
  // Saved in the game, but the coach moved the end of the first half later.
  loss('poza-gra', 1500, { playerNumber: 7, result: 'nothing' }),
]
const match = createMatch('a', '2026-12-30')
Object.assign(match.halves[0], { startSeconds: 0, endSeconds: 1300 })
Object.assign(match.halves[1], { startSeconds: 1900, endSeconds: 3200 })
match.events = events

test.each<[Partial<EventFilter>, string[]]>([
  [{}, events.map(({ id }) => id)],
  [{ team: 'away' }, ['gol-gosci7', 'aut-gosci', 'strata-gosci']],
  [{ type: 'shot' }, ['gol7', 'obrona7', 'gol-gosci7', 'gol-nieznany', 'samoboj']],
  [{ type: 'set-piece' }, ['rozny', 'aut-gosci']],
  [{ type: 'dangerous-loss' }, ['strata10', 'strata-gosci', 'poza-gra']],
  // The last second still belongs to the half, and events outside the game to neither.
  [{ half: 1 }, ['gol7', 'gol-gosci7', 'gol-nieznany', 'rozny', 'strata10']],
  [{ half: 2 }, ['obrona7', 'samoboj', 'aut-gosci', 'strata-gosci']],
  // The same words mean different results in different types.
  [{ type: 'shot', result: 'goal' }, ['gol7', 'gol-gosci7', 'gol-nieznany']],
  [{ type: 'dangerous-loss', result: 'goal' }, ['strata-gosci']],
  [{ type: 'set-piece', result: 'shot' }, ['rozny']],
  [{ type: 'dangerous-loss', result: 'shot' }, ['strata10']],
  [{ type: 'shot', result: 'own-goal' }, ['samoboj']],
  // The same number in the other team is another player.
  [{ team: 'home', player: 7 }, ['gol7', 'obrona7', 'poza-gra']],
  [{ team: 'away', player: 7 }, ['gol-gosci7']],
  // An own goal and a set piece have no player, which is not the same as an unknown one.
  [{ team: 'home', player: 'unknown' }, ['gol-nieznany']],
  [{ team: 'home', type: 'shot', result: 'saved', player: 7, half: 2 }, ['obrona7']],
  [{ team: 'home', type: 'shot', result: 'saved', player: 7, half: 1 }, []],
  [{ team: 'away', type: 'shot', half: 2 }, []],
])('filtr %o zostawia %o', (changes, ids) => {
  expect(filterEvents(match, { ...ALL_EVENTS, ...changes }).map(({ id }) => id)).toEqual(ids)
})

test('mecz bez akcji i bez zaznaczonych połów daje pusty wynik', () => {
  const empty = createMatch('b', '2026-12-30')
  expect(filterEvents(empty, ALL_EVENTS)).toEqual([])
  expect(filterEvents({ ...empty, events }, { ...ALL_EVENTS, half: 1 })).toEqual([])
})

test('zmiana rodzaju czyści wynik, a zmiana drużyny czyści zawodnika', () => {
  const filter: EventFilter = { team: 'home', type: 'shot', result: 'goal', player: 7, half: 1 }

  expect(changeFilter(filter, { type: 'dangerous-loss' })).toEqual({
    ...filter,
    type: 'dangerous-loss',
    result: 'all',
  })
  expect(changeFilter(filter, { team: 'away' })).toEqual({ ...filter, team: 'away', player: 'all' })
  expect(changeFilter(filter, { type: 'set-piece' })).toMatchObject({ result: 'all', player: 'all' })
  expect(changeFilter(filter, { half: 2 })).toEqual({ ...filter, half: 2 })
  expect(changeFilter(filter, { team: 'home', type: 'shot' })).toEqual(filter)
})

test('do wyboru są zawodnicy z akcjami drużyny, a wybrany zostaje także bez akcji', () => {
  const home: EventFilter = { ...ALL_EVENTS, team: 'home' }

  expect(getFilterPlayers(events, home)).toEqual([7, 10, 'unknown'])
  expect(getFilterPlayers(events, { ...home, player: 9 })).toEqual([7, 9, 10, 'unknown'])
  expect(getFilterPlayers([], home)).toEqual([])
})

test('filtr jest włączony, gdy ma choć jeden warunek', () => {
  expect(isFiltering(ALL_EVENTS)).toBe(false)
  expect(isFiltering({ ...ALL_EVENTS, half: 2 })).toBe(true)
})
