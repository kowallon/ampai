import type { Match, PitchPosition } from '../match/match'
import type { Point } from '../match/PitchDrawing'
import { toMeters, toPitchPosition } from '../match/pitchPosition'

/*
 * The map shows only the half that is attacked, turned so that its goal is at the top.
 * Saved places do not know about it: they are always percents of the whole pitch, attacking right.
 * It is a quarter-turn, not a mirror image, so the left side of the attack stays on the left.
 */

/** Meters from the top left corner of the map. */
export function toMapPoint(
  { x, y }: PitchPosition,
  { lengthMeters, widthMeters }: Match['pitch'],
): Point {
  return { x: (y / 100) * widthMeters, y: ((100 - x) / 100) * lengthMeters }
}

/** Converts a click, given where the half is drawn. Outside the lines it gives the nearest place. */
export function toHalfPosition(
  click: { clientX: number; clientY: number },
  half: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): PitchPosition {
  const { x: across, y: down } = toPitchPosition(click, half)
  return { x: 100 - down / 2, y: across }
}

export function getMeters(a: PitchPosition, b: PitchPosition, size: Match['pitch']): number {
  const [from, to] = [toMeters(a, size), toMeters(b, size)]
  return Math.hypot(to.x - from.x, to.y - from.y)
}
