import type { Shot } from './match'
import { isGoal } from './matchEvents'
import { getHandSide, getHeightLevel, type HandSide, type HeightLevel } from './shotAim'
import { getSector, isOnTarget, type Lane, type Zone } from './statistics'

export type ShotFilter = {
  result: 'all' | 'on-target' | 'missed' | 'goal'
  hand: 'all' | HandSide
  height: 'all' | HeightLevel
  zone: 'all' | Zone
  lane: 'all' | Lane
}

export const ALL_SHOTS: ShotFilter = {
  result: 'all',
  hand: 'all',
  height: 'all',
  zone: 'all',
  lane: 'all',
}

/** A shot stays when it meets every condition; "all" is always met. */
export function matchesShotFilter(
  shot: Shot,
  { result, hand, height, zone, lane }: ShotFilter,
): boolean {
  const sector = getSector(shot.position)
  return (
    matchesResult(shot, result) &&
    (hand === 'all' || getHandSide(shot) === hand) &&
    (height === 'all' || getHeightLevel(shot) === height) &&
    (zone === 'all' || sector.zone === zone) &&
    (lane === 'all' || sector.lane === lane)
  )
}

export function filterShots(shots: Shot[], filter: ShotFilter): Shot[] {
  return shots.filter((shot) => matchesShotFilter(shot, filter))
}

/** A blocked shot is neither on target nor missed, so it is seen only among all shots. */
function matchesResult(shot: Shot, result: ShotFilter['result']): boolean {
  switch (result) {
    case 'all':
      return true
    case 'on-target':
      return isOnTarget(shot)
    case 'missed':
      return shot.result === 'missed'
    case 'goal':
      return isGoal(shot)
  }
}
