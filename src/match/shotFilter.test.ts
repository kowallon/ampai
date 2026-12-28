import { expect, test } from 'vitest'
import type { Shot } from './match'
import { ALL_SHOTS, filterShots, type ShotFilter } from './shotFilter'

function shot(id: string, result: Shot['result'], x: number, y: number, changes: Partial<Shot> = {}): Shot {
  return {
    id,
    type: 'shot',
    seconds: 200,
    team: 'home',
    playerNumber: null,
    position: { x, y },
    result,
    setPieceId: null,
    assist: null,
    aim: null,
    aimHeight: null,
    goalkeeperHand: null,
    note: '',
    source: 'human',
    approved: true,
    highlighted: false,
    ...changes,
  }
}

const shots = [
  shot('gol', 'goal', 90, 10, { aim: 10, aimHeight: 10, goalkeeperHand: 'right' }),
  shot('obrona', 'saved', 90, 90, { aim: 90, aimHeight: 90, goalkeeperHand: 'right' }),
  shot('pudlo', 'missed', 50, 50, { aim: 50, goalkeeperHand: 'left' }),
  shot('blok', 'blocked', 10, 50),
  shot('samoboj', 'own-goal', 95, 50),
]

test.each<[Partial<ShotFilter>, string[]]>([
  [{}, ['gol', 'obrona', 'pudlo', 'blok', 'samoboj']],
  [{ result: 'on-target' }, ['gol', 'obrona']],
  [{ result: 'missed' }, ['pudlo']],
  [{ result: 'goal' }, ['gol', 'samoboj']],
  [{ hand: 'hand' }, ['gol']],
  [{ hand: 'no-hand' }, ['obrona']],
  [{ hand: 'center' }, ['pudlo']],
  [{ height: 'low' }, ['gol']],
  [{ height: 'high' }, ['obrona']],
  [{ hand: 'hand', height: 'low' }, ['gol']],
  [{ hand: 'no-hand', height: 'low' }, []],
  [{ zone: 'defence' }, ['blok']],
  [{ zone: 'middle' }, ['pudlo']],
  [{ zone: 'attack' }, ['gol', 'obrona', 'samoboj']],
  [{ lane: 'left' }, ['gol']],
  [{ lane: 'center' }, ['pudlo', 'blok', 'samoboj']],
  [{ lane: 'right' }, ['obrona']],
  [{ zone: 'attack', lane: 'center' }, ['samoboj']],
  [{ result: 'on-target', hand: 'no-hand', zone: 'attack', lane: 'right' }, ['obrona']],
  [{ result: 'missed', zone: 'attack' }, []],
])('filtr %o zostawia %o', (changes, ids) => {
  expect(filterShots(shots, { ...ALL_SHOTS, ...changes }).map(({ id }) => id)).toEqual(ids)
})
