import { expect, test } from 'vitest'
import { createMatch, type GameBreak, type Match } from './match'
import { findTimeProblem } from './matchRules'

type Times = [start: number | null, end: number | null]

/** By default the halves last from 100 to 1300 and from 2000 to 3200 seconds. */
function matchWith({
  first = [100, 1300],
  second = [2000, 3200],
  breaks = [],
}: {
  first?: Times
  second?: Times
  breaks?: [start: number, end: number | null][]
}): Match {
  const match = createMatch('mecz-1', '2026-12-28')
  Object.assign(match.halves[0], { startSeconds: first[0], endSeconds: first[1] })
  Object.assign(match.halves[1], { startSeconds: second[0], endSeconds: second[1] })
  match.breaks = breaks.map(
    ([startSeconds, endSeconds], index): GameBreak => ({
      id: `przerwa-${index}`,
      startSeconds,
      endSeconds,
      reason: null,
    }),
  )
  return match
}

test('nowy mecz bez zaznaczonych czasów jest poprawny', () => {
  expect(findTimeProblem(createMatch('mecz-1', '2026-12-28'))).toBeNull()
})

test.each<[string, Times, Times]>([
  ['obie połowy pełne', [100, 1300], [2000, 3200]],
  ['trwa 1. połowa', [100, null], [null, null]],
  ['bez końca 1. połowy', [100, null], [2000, 3200]],
  ['tylko 2. połowa', [null, null], [2000, 3200]],
])('poprawne połowy: %s', (_name, first, second) => {
  expect(findTimeProblem(matchWith({ first, second }))).toBeNull()
})

test.each<[string, Times, Times, string]>([
  ['koniec 1. przed początkiem', [1300, 100], [2000, 3200], 'Koniec 1. połowy'],
  ['koniec 1. równy początkowi', [100, 100], [2000, 3200], 'Koniec 1. połowy'],
  ['koniec 2. przed początkiem', [100, 1300], [3200, 2000], 'Koniec 2. połowy'],
  ['połowy się nakładają', [100, 1300], [1200, 2400], 'po 1. połowie'],
  ['połowy mają wspólną sekundę', [100, 1300], [1300, 2400], 'po 1. połowie'],
  ['2. przed 1. bez końca', [2000, null], [100, null], 'po 1. połowie'],
  ['sam koniec 2. przed 1.', [2000, null], [null, 100], 'po 1. połowie'],
])('błędne połowy: %s', (_name, first, second, message) => {
  expect(findTimeProblem(matchWith({ first, second }))).toContain(message)
})

test.each<[string, [number, number | null][]]>([
  ['w obu połowach', [[200, 260], [2100, 2160]]],
  ['cała połowa', [[100, 1300]]],
  ['jedna zaraz po drugiej', [[200, 260], [260, 300]]],
  ['trwająca', [[200, null]]],
  ['trwająca po zakończonej, wpisane w odwrotnej kolejności', [[300, null], [200, 260]]],
  ['trwająca przed późniejszą', [[300, 350], [200, null]]],
])('poprawne przerwy: %s', (_name, breaks) => {
  expect(findTimeProblem(matchWith({ breaks }))).toBeNull()
})

test.each<[string, [number, number | null][], string]>([
  ['koniec przed początkiem', [[260, 200]], 'Koniec przerwy od 4:20'],
  ['przed meczem', [[50, 90]], 'Przerwa od 0:50 wychodzi poza połowę'],
  ['między połowami', [[1400, 1500]], 'wychodzi poza połowę'],
  ['trwająca między połowami', [[1400, null]], 'wychodzi poza połowę'],
  ['kończy się po połowie', [[1250, 1350]], 'wychodzi poza połowę'],
  ['od 1. do 2. połowy', [[1250, 2100]], 'wychodzi poza połowę'],
  ['nakładają się', [[200, 300], [250, 350]], 'Przerwy od 3:20 i od 4:10 nakładają się'],
  ['jedna w drugiej', [[200, 400], [250, 300]], 'nakładają się'],
  ['nowa w odwrotnej kolejności', [[250, 350], [200, 300]], 'nakładają się'],
  ['trwająca od tej samej sekundy co następna', [[200, null], [200, 260]], 'nakładają się'],
  ['dwie bez końca', [[300, null], [200, null]], 'Przerwy od 3:20 i od 5:00 nie mają końca'],
])('błędne przerwy: %s', (_name, breaks, message) => {
  expect(findTimeProblem(matchWith({ breaks }))).toContain(message)
})

test('przerwa bez zaznaczonych połów jest odrzucana', () => {
  const match = matchWith({ first: [null, null], second: [null, null], breaks: [[200, 260]] })

  expect(findTimeProblem(match)).toContain('wychodzi poza połowę')
})

test('zmiana połowy, po której przerwa jest poza nią, jest odrzucana', () => {
  const breaks: [number, number][] = [[1200, 1260]]

  expect(findTimeProblem(matchWith({ first: [100, 1300], breaks }))).toBeNull()
  expect(findTimeProblem(matchWith({ first: [100, 1250], breaks }))).toContain('Przerwa od 20:00')
  expect(findTimeProblem(matchWith({ first: [1210, 1300], breaks }))).toContain('Przerwa od 20:00')
})

test('sprawdzanie nie zmienia kolejności przerw w meczu', () => {
  const match = matchWith({ breaks: [[300, 360], [200, 260]] })
  findTimeProblem(match)

  expect(match.breaks.map((gameBreak) => gameBreak.startSeconds)).toEqual([300, 200])
})
