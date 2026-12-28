import { expect, test } from 'vitest'
import { createMatch } from './match'
import { convertPosition, toMeters, toPitchPosition } from './pitchPosition'

const homeRight = { homeAttacks: 'right' } as const
const homeLeft = { homeAttacks: 'left' } as const

test('drużyna atakująca w prawo ma w danych to samo miejsce co na ekranie', () => {
  const clicked = { x: 90, y: 20 }

  expect(convertPosition(clicked, 'home', homeRight)).toEqual(clicked)
  expect(convertPosition(clicked, 'away', homeLeft)).toEqual(clicked)
})

test('miejsce drużyny atakującej w lewo obraca się o pół obrotu', () => {
  const clicked = { x: 10, y: 20 }

  expect(convertPosition(clicked, 'home', homeLeft)).toEqual({ x: 90, y: 80 })
  expect(convertPosition(clicked, 'away', homeRight)).toEqual({ x: 90, y: 80 })
})

test('rogi i środek boiska', () => {
  expect(convertPosition({ x: 0, y: 0 }, 'away', homeRight)).toEqual({ x: 100, y: 100 })
  expect(convertPosition({ x: 100, y: 0 }, 'away', homeRight)).toEqual({ x: 0, y: 100 })
  expect(convertPosition({ x: 50, y: 50 }, 'away', homeRight)).toEqual({ x: 50, y: 50 })
})

test('ta sama akcja przed zmianą stron i po niej ma w danych to samo miejsce', () => {
  const [first, second] = createMatch('mecz-1', '2026-12-28').halves

  // The home team attacks right in the first half and left in the second one.
  expect(convertPosition({ x: 85, y: 30 }, 'home', first)).toEqual(
    convertPosition({ x: 15, y: 70 }, 'home', second),
  )
})

test.each(['home', 'away'] as const)('miejsce z danych wraca na to samo miejsce ekranu: %s', (team) => {
  const clicked = { x: 12.5, y: 75 }

  for (const half of [homeRight, homeLeft]) {
    expect(convertPosition(convertPosition(clicked, team, half), team, half)).toEqual(clicked)
  }
})

test('metry zależą od wymiarów boiska w danym meczu', () => {
  const position = { x: 75, y: 50 }

  expect(toMeters(position, { lengthMeters: 60, widthMeters: 40 })).toEqual({ x: 45, y: 20 })
  expect(toMeters(position, { lengthMeters: 50, widthMeters: 35 })).toEqual({ x: 37.5, y: 17.5 })
})

test('skrajne miejsca w metrach leżą na liniach boiska', () => {
  const pitch = { lengthMeters: 55, widthMeters: 38.5 }

  expect(toMeters({ x: 0, y: 0 }, pitch)).toEqual({ x: 0, y: 0 })
  expect(toMeters({ x: 100, y: 100 }, pitch)).toEqual({ x: 55, y: 38.5 })
})

// The same places on a big and on a small drawing of the pitch.
test.each([
  { left: 100, top: 50, width: 600, height: 400 },
  { left: 10, top: 700, width: 240, height: 160 },
])('kliknięcie trafia we właściwe miejsce przy szerokości $width', (drawn) => {
  const click = (x: number, y: number) =>
    toPitchPosition(
      { clientX: drawn.left + x * drawn.width, clientY: drawn.top + y * drawn.height },
      drawn,
    )

  expect(click(0, 0)).toEqual({ x: 0, y: 0 })
  expect(click(1, 1)).toEqual({ x: 100, y: 100 })
  expect(click(0.5, 0.5)).toEqual({ x: 50, y: 50 })
  expect(click(0.25, 0.75)).toEqual({ x: 25, y: 75 })
})

test('kliknięcie poza liniami daje najbliższe miejsce na linii', () => {
  const drawn = { left: 100, top: 50, width: 600, height: 400 }

  expect(toPitchPosition({ clientX: 80, clientY: 30 }, drawn)).toEqual({ x: 0, y: 0 })
  expect(toPitchPosition({ clientX: 720, clientY: 250 }, drawn)).toEqual({ x: 100, y: 50 })
  expect(toPitchPosition({ clientX: 400, clientY: 470 }, drawn)).toEqual({ x: 50, y: 100 })
})
