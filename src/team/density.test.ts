import { expect, test } from 'vitest'
import type { PitchPosition } from '../match/match'
import { getContour, getDensity, type Density } from './density'

// Two points of the grid are exactly one meter apart.
const size = { lengthMeters: 60, widthMeters: 40 }
const at = ({ columns, values }: Density, x: number, y: number) => values[y * columns + x]!
/** Numbers of a path, as x and y after each other. */
const numbers = (path: string) => (path.match(/-?[\d.]+/g) ?? []).map(Number)

test('bez zdarzeń nie ma gęstości ani plam', () => {
  const density = getDensity([], size)
  expect(density.max).toBe(0)
  expect(density.values).toHaveLength(61 * 41)
  expect(getContour(density, 0.1)).toBe('')
})

test('jedno zdarzenie daje najwyższą wartość właśnie w swoim miejscu', () => {
  const density = getDensity([{ x: 75, y: 25 }], size)
  expect(at(density, 45, 10)).toBeCloseTo(1)
  expect(density.values.indexOf(density.max)).toBe(10 * 61 + 45)
  expect(density.values.filter((value) => value === density.max)).toHaveLength(1)
})

test('dwa zdarzenia w tym samym miejscu dają dwa razy więcej, wszędzie', () => {
  const place = { x: 75, y: 25 }
  const one = getDensity([place], size)
  const two = getDensity([place, place], size)
  two.values.forEach((value, index) => expect(value).toBeCloseTo(2 * one.values[index]!))
})

test('kolejność zdarzeń nic nie zmienia', () => {
  const places: PitchPosition[] = [{ x: 90, y: 40 }, { x: 80, y: 60 }, { x: 85, y: 45 }]
  const forward = getDensity(places, size)
  const back = getDensity(places.toReversed(), size)
  back.values.forEach((value, index) => expect(value).toBeCloseTo(forward.values[index]!, 10))
})

test('plama jest okrągła w metrach, a nie w procentach', () => {
  const density = getDensity([{ x: 50, y: 50 }], size)
  // Five meters from the place in every direction.
  const around = [at(density, 35, 20), at(density, 25, 20), at(density, 30, 25), at(density, 30, 15)]
  around.forEach((value) => expect(value).toBeCloseTo(around[0]!))
  // 3 m and 4 m away is also five meters.
  expect(at(density, 33, 24)).toBeCloseTo(around[0]!)
})

test.each([
  [size, { x: 0, y: 0 }],
  [size, { x: 100, y: 100 }],
  [{ lengthMeters: 57.5, widthMeters: 33.3 }, { x: 100, y: 50 }],
])('plama przy linii i w rogu nie wychodzi poza boisko', (pitch, place) => {
  const density = getDensity([place], pitch)
  const path = numbers(getContour(density, 0.05))
  const [xs, ys] = [0, 1].map((rest) => path.filter((_, index) => index % 2 === rest))

  expect(xs!.length).toBeGreaterThan(0)
  expect(Math.min(...xs!)).toBeGreaterThanOrEqual(0)
  expect(Math.max(...xs!)).toBeLessThanOrEqual(pitch.lengthMeters)
  expect(Math.min(...ys!)).toBeGreaterThanOrEqual(0)
  expect(Math.max(...ys!)).toBeLessThanOrEqual(pitch.widthMeters)
})

test('brzeg plamy leży tam, gdzie gęstość ma dany poziom', () => {
  const spread = 4
  const density = getDensity([{ x: 50, y: 50 }], size, spread)
  const path = numbers(getContour(density, Math.exp(-0.5)))
  const distances = path.flatMap((x, index) =>
    index % 2 === 0 ? [Math.hypot(x - 30, path[index + 1]! - 20)] : [],
  )
  // At this level the edge is exactly one spread away.
  expect(Math.max(...distances)).toBeCloseTo(spread, 1)
})
