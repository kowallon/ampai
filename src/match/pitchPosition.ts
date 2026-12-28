import type { Half, Match, PitchPosition, TeamSide } from './match'

/**
 * Converts a place seen on the screen to the one saved in an event, where the team attacks right.
 * The same function converts it back, because two half-turns give the original place.
 */
export function convertPosition(
  position: PitchPosition,
  team: TeamSide,
  { homeAttacks }: Pick<Half, 'homeAttacks'>,
): PitchPosition {
  const attacksRight = (team === 'home') === (homeAttacks === 'right')
  // A half-turn, not a mirror image: a team's left wing must stay its left wing.
  return attacksRight ? position : { x: 100 - position.x, y: 100 - position.y }
}

/** Distances from the top left corner, for the pitch size of this match. */
export function toMeters(
  { x, y }: PitchPosition,
  { lengthMeters, widthMeters }: Match['pitch'],
): { x: number; y: number } {
  return { x: (x / 100) * lengthMeters, y: (y / 100) * widthMeters }
}

/**
 * Converts a click to a place on the pitch seen on the screen, given where the pitch is drawn.
 * A click outside the lines gives the nearest place on a line, so corners are easy to mark.
 */
export function toPitchPosition(
  { clientX, clientY }: { clientX: number; clientY: number },
  { left, top, width, height }: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): PitchPosition {
  return {
    x: clampPercent(((clientX - left) / width) * 100),
    y: clampPercent(((clientY - top) / height) * 100),
  }
}

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, value))
}
