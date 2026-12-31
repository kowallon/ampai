import type { Match, PitchPosition, Shot } from './match'
import { sortEvents, type EventDraft } from './matchEvents'

/** From the WAFF laws, in meters. It is the same on every pitch, unlike the size of the pitch. */
export const GOAL_WIDTH = 5
/** How far beside the goal a missed shot can be marked, in percent of the goal width. */
export const AIM_MARGIN = 60
/** The space over and under the goal in its drawing, in percent of the goal height. */
export const AIM_ABOVE = 30
export const AIM_BELOW = 15
/** Where a missed shot goes when it was clicked inside the goal. */
const JUST_OVER_GOAL = 115
/** Half of the goal, 1 m. The border belongs to the high part. */
export const HIGH_FROM = 50
/** The middle of the goal is its middle third. Both borders belong to it, so the sides are equal. */
export const GOAL_THIRDS = [100 / 3, 200 / 3] as const

type AimedShot = Pick<Shot, 'aim' | 'position'>

/** A blocked shot never reached the goal, and an own goal is not a shot. */
export function canHaveAim(result: Shot['result'] | null): boolean {
  return result === 'goal' || result === 'saved' || result === 'missed'
}

export function needsAim({ type, shotResult }: EventDraft): boolean {
  return type === 'shot' && canHaveAim(shotResult)
}

export type MarkedAim = Pick<Shot, 'aim' | 'aimHeight'>

/**
 * The marked aim without the parts that do not fit the result: only a missed shot can go beside
 * the goal or over it.
 */
export function fitAim(result: Shot['result'] | null, { aim, aimHeight }: MarkedAim): MarkedAim {
  const isBetweenPosts = aim !== null && aim >= 0 && aim <= 100
  if (aim === null || !canHaveAim(result) || (result !== 'missed' && !isBetweenPosts)) {
    return { aim: null, aimHeight: null }
  }
  const isInGoal = isBetweenPosts && aimHeight !== null && aimHeight <= 100
  return { aim, aimHeight: isInGoal === (result !== 'missed') ? aimHeight : null }
}

export function getAim(draft: EventDraft): number | null {
  return needsAim(draft) ? fitAim(draft.shotResult, draft).aim : null
}

export function getAimHeight(draft: EventDraft): number | null {
  return needsAim(draft) ? fitAim(draft.shotResult, draft).aimHeight : null
}

export type AimPoint = { aim: number; aimHeight: number }

/**
 * Moves a click to the nearest place that fits the result. A goal or a saved shot is always in the
 * goal, and a missed one clicked inside the goal went over it.
 */
export function moveAim(result: Shot['result'] | null, point: AimPoint): AimPoint {
  if (result !== 'missed') {
    return { aim: clamp(point.aim, 0, 100), aimHeight: clamp(point.aimHeight, 0, 100) }
  }
  const aim = clamp(point.aim, -AIM_MARGIN, 100 + AIM_MARGIN)
  const lowest = aim >= 0 && aim <= 100 ? JUST_OVER_GOAL : 0
  return { aim, aimHeight: clamp(point.aimHeight, lowest, 100 + AIM_ABOVE) }
}

export function setDraftAim(draft: EventDraft, point: AimPoint): EventDraft {
  return { ...draft, ...moveAim(draft.shotResult, point) }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Converts a click to an aim, given where the drawing of the goal with its margins is. */
export function toAim(
  click: { clientX: number; clientY: number },
  { left, top, width, height }: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): AimPoint {
  return {
    aim: ((click.clientX - left) / width) * (100 + 2 * AIM_MARGIN) - AIM_MARGIN,
    // On the screen y grows down, and the height of the ball grows up.
    aimHeight: 100 + AIM_ABOVE - ((click.clientY - top) / height) * (AIM_ABOVE + 100 + AIM_BELOW),
  }
}

/** The place on the goal line, saved like other places: the team attacks right, its left is at the top. */
export function getAimPosition(aim: number, { widthMeters }: Match['pitch']): PitchPosition {
  const fromMiddle = ((aim - 50) / 100) * GOAL_WIDTH
  return { x: 100, y: 50 + (fromMiddle / widthMeters) * 100 }
}

/**
 * The coach's answer. A new shot takes it from the previous shot of the same team, because the
 * goalkeeper is probably the same. A corrected shot does not, so nothing is added to it silently.
 */
export function getGoalkeeperHand(match: Match, draft: EventDraft): Shot['goalkeeperHand'] {
  if (!needsAim(draft)) return null
  if (draft.goalkeeperHand || draft.original) return draft.goalkeeperHand
  const previous = sortEvents(match.events).findLast(
    (event) =>
      event.type === 'shot' &&
      event.team === draft.team &&
      event.seconds <= draft.seconds &&
      event.goalkeeperHand !== null,
  )
  return previous?.type === 'shot' ? previous.goalkeeperHand : null
}

type GoalSide = 'left' | 'center' | 'right'

/** The part of the goal as the shooter sees it. A shot beside the goal belongs to the nearer side. */
function getGoalSide(aim: number): GoalSide {
  if (aim < GOAL_THIRDS[0]) return 'left'
  return aim > GOAL_THIRDS[1] ? 'right' : 'center'
}

export const POST_SIDES = ['near', 'far', 'center', 'front'] as const
/** "Front" is a shot from between the posts, which has no near or far post. */
export type PostSide = (typeof POST_SIDES)[number]

/** Null when the aim is not filled in. */
export function getPostSide({ aim, position }: AimedShot, pitch: Match['pitch']): PostSide | null {
  if (aim === null) return null
  const leftPost = getAimPosition(0, pitch).y
  const rightPost = getAimPosition(100, pitch).y
  if (position.y >= leftPost && position.y <= rightPost) return 'front'
  const goalSide = getGoalSide(aim)
  if (goalSide === 'center') return 'center'
  return goalSide === (position.y < leftPost ? 'left' : 'right') ? 'near' : 'far'
}

export const HAND_SIDES = ['hand', 'no-hand', 'center'] as const
export type HandSide = (typeof HAND_SIDES)[number]

/** Null when the aim or the hand is not known. */
export function getHandSide({ aim, goalkeeperHand }: Pick<Shot, 'aim' | 'goalkeeperHand'>): HandSide | null {
  if (aim === null || goalkeeperHand === null || goalkeeperHand === 'unknown') return null
  const goalSide = getGoalSide(aim)
  if (goalSide === 'center') return 'center'
  // The goalkeeper faces the shooter, so the goalkeeper's right hand is on the shooter's left.
  return goalSide === (goalkeeperHand === 'right' ? 'left' : 'right') ? 'hand' : 'no-hand'
}

export const HEIGHT_LEVELS = ['low', 'high'] as const
export type HeightLevel = (typeof HEIGHT_LEVELS)[number]

/** Null when the height is not filled in. A shot over the goal is high. */
export function getHeightLevel({ aimHeight }: Pick<Shot, 'aimHeight'>): HeightLevel | null {
  if (aimHeight === null) return null
  return aimHeight < HIGH_FROM ? 'low' : 'high'
}
