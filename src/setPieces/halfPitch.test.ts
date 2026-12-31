import { expect, test } from 'vitest'
import { getAimPosition } from '../match/shotAim'
import { getMeters, toHalfPosition, toMapPoint } from './halfPitch'

const size = { lengthMeters: 60, widthMeters: 40 }
/** The attacked half drawn with 10 pixels for a meter, not in the corner of the screen. */
const half = new DOMRect(100, 50, 400, 300)
const click = (x: number, y: number) => toHalfPosition({ clientX: 100 + x, clientY: 50 + y }, half)

test('narożniki: lewa strona ataku jest na mapie po lewej', () => {
  expect(click(0, 0)).toEqual({ x: 100, y: 0 })
  expect(click(400, 0)).toEqual({ x: 100, y: 100 })
})

test('kliknięcia przy słupkach zgadzają się z miejscem bramki', () => {
  // The goal is 5 m wide, in the middle of 40 m.
  expect(click(175, 0)).toEqual(getAimPosition(0, size))
  expect(click(225, 0)).toEqual(getAimPosition(100, size))
})

test('dół mapy to linia środkowa', () => {
  expect(click(200, 300)).toEqual({ x: 50, y: 50 })
})

test('kliknięcie poza liniami daje najbliższe miejsce', () => {
  expect(click(-20, -20)).toEqual({ x: 100, y: 0 })
  expect(click(420, 150)).toEqual({ x: 75, y: 100 })
  expect(click(200, 330)).toEqual({ x: 50, y: 50 })
})

test('miejsce z kliknięcia rysuje się tam, gdzie kliknięto, przy każdych wymiarach', () => {
  expect(toMapPoint(click(120, 90), size)).toEqual({ x: 12, y: 9 })
  // The same percents on a bigger pitch: the place moves with its lines.
  const point = toMapPoint(click(120, 90), { lengthMeters: 70, widthMeters: 50 })
  expect(point.x).toBeCloseTo(15)
  expect(point.y).toBeCloseTo(10.5)
})

test('odległość jest w metrach, a nie w procentach', () => {
  expect(getMeters({ x: 100, y: 0 }, { x: 95, y: 10 }, size)).toBeCloseTo(5)
})
