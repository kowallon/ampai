import type { Shot } from './match'
import { isGoal } from './matchEvents'
import { getHandSide, type HandSide } from './shotAim'
import { getSector, isOnTarget, type Lane, type Zone } from './statistics'

export type ShotFilter = {
  result: 'all' | 'on-target' | 'missed' | 'goal'
  hand: 'all' | HandSide
  zone: 'all' | Zone
  lane: 'all' | Lane
}

export const ALL_SHOTS: ShotFilter = { result: 'all', hand: 'all', zone: 'all', lane: 'all' }

/** A shot stays when it meets every condition; "all" is always met. */
export function filterShots(shots: Shot[], { result, hand, zone, lane }: ShotFilter): Shot[] {
  return shots.filter((shot) => {
    const sector = getSector(shot.position)
    return (
      matchesResult(shot, result) &&
      (hand === 'all' || getHandSide(shot) === hand) &&
      (zone === 'all' || sector.zone === zone) &&
      (lane === 'all' || sector.lane === lane)
    )
  })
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
