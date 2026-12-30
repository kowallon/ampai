import type { Match, PitchPosition } from '../match/match'
import { toMeters } from '../match/pitchPosition'

/** How far one event spreads: at this distance it still gives about 60% of its value. */
export const SPREAD_METERS = 3

/** How many events are around each point of a grid. One event gives 1 exactly in its place. */
export type Density = {
  /** Number of points, also on both edges of the pitch, so the grid never goes beyond it. */
  columns: number
  rows: number
  /** Distance between the points in meters, about 1. */
  stepX: number
  stepY: number
  /** Row after row, from the top left corner. */
  values: number[]
  max: number
}

/** Every event adds the same round stain, and the stains add up. */
export function getDensity(
  places: PitchPosition[],
  size: Match['pitch'],
  spread = SPREAD_METERS,
): Density {
  const { lengthMeters: length, widthMeters: width } = size
  const columns = Math.ceil(length) + 1
  const rows = Math.ceil(width) + 1
  const stepX = length / (columns - 1)
  const stepY = width / (rows - 1)
  const values = Array.from({ length: columns * rows }, () => 0)

  // In meters, because one percent of the length is longer than one percent of the width.
  for (const { x, y } of places.map((place) => toMeters(place, size))) {
    // The stain is a product of its two directions, so its slow part is counted once for each.
    const across = Array.from({ length: columns }, (_, column) => fade(column * stepX - x, spread))
    for (let row = 0; row < rows; row += 1) {
      const down = fade(row * stepY - y, spread)
      for (let column = 0; column < columns; column += 1) {
        values[row * columns + column]! += down * across[column]!
      }
    }
  }
  return { columns, rows, stepX, stepY, values, max: values.reduce((a, b) => Math.max(a, b), 0) }
}

/** The bell curve: 1 in the middle and almost nothing beyond three spreads. */
function fade(distance: number, spread: number): number {
  return Math.exp(-(distance ** 2) / (2 * spread ** 2))
}

/** An SVG path, in meters, around every place where the density is at least this high. */
export function getContour(density: Density, level: number): string {
  const { columns, rows } = density
  let path = ''
  for (let row = 0; row < rows - 1; row += 1) {
    for (let column = 0; column < columns - 1; column += 1) {
      path += getSquarePart(density, level, column, row)
    }
  }
  return path
}

/** The part of one square of the grid that is above the level; its edge is cut between the points. */
function getSquarePart(
  { columns, stepX, stepY, values }: Density,
  level: number,
  column: number,
  row: number,
): string {
  const corners = [
    [column, row],
    [column + 1, row],
    [column + 1, row + 1],
    [column, row + 1],
  ].map(([x, y]) => ({ x: x! * stepX, y: y! * stepY, value: values[y! * columns + x!]! }))

  const points = corners.flatMap((corner, index) => {
    const next = corners[(index + 1) % 4]!
    const isIn = corner.value >= level
    const own = isIn ? [corner] : []
    if (isIn === next.value >= level) return own
    const part = (level - corner.value) / (next.value - corner.value)
    return [
      ...own,
      { x: corner.x + part * (next.x - corner.x), y: corner.y + part * (next.y - corner.y) },
    ]
  })
  if (points.length < 3) return ''
  return `M${points.map(({ x, y }) => `${round(x)} ${round(y)}`).join('L')}Z`
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}
