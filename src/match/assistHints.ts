import { getAssistKind, getAssistNumbers, getAssistPosition, needsAssist } from './assists'
import { findAttackOfShot, findShotOfAttack, getLinkedAttack } from './attacks'
import { getLastPass, type LastPass } from './attackSteps'
import { convertAttack } from './eventPlaces'
import type { Assist, Attack, Match, MatchEvent, PitchPosition } from './match'
import type { EventDraft } from './matchEvents'
import { toMeters } from './pitchPosition'

/** Two clicks never hit the same point, so only a bigger distance means another place. */
const SAME_PLACE_METERS = 5

/**
 * The last pass of the linked attack, when it is not the same as the assist in the form.
 * It is only a suggestion; the assist is changed by the coach. The place is as seen on the screen.
 */
export function getAssistHint(match: Match, draft: EventDraft): LastPass | null {
  const attack = needsAssist(draft) ? getLinkedAttack(match, draft) : null
  const pass = attack && getLastPass(convertAttack(match, attack))
  if (!pass) return null
  // The scorer cannot be chosen as the passing player, so such a number would be useless.
  const isPossible = getAssistNumbers(match, draft).some((number) => number === pass.playerNumber)
  const hint = isPossible ? pass : { ...pass, playerNumber: null }
  return isSameAssist(match, hint, getDraftAssist(match, draft)) ? null : hint
}

/**
 * Where the ball was led from between the assist and the goal, as known from the linked attack.
 * Empty when there was no dribble, or when the drawing shows another pass than the assist.
 */
export function getAssistCarry(match: Match, shot: MatchEvent): PitchPosition[] {
  const attack = findAttackOfShot(match.attacks, shot.id)
  return attack && shot.type === 'shot' ? getCarry(match, attack, shot.assist) : []
}

/** The same places as seen on the screen. */
export function getScreenCarry(match: Match, shot: MatchEvent): PitchPosition[] {
  const attack = findAttackOfShot(match.attacks, shot.id)
  if (!attack || getAssistCarry(match, shot).length === 0) return []
  return getLastPass(convertAttack(match, attack))?.carry ?? []
}

/** The same for the goal in the form, also as seen on the screen. */
export function getDraftCarry(match: Match, draft: EventDraft): PitchPosition[] {
  const attack = needsAssist(draft) ? getLinkedAttack(match, draft) : null
  return attack ? getCarry(match, convertAttack(match, attack), getDraftAssist(match, draft)) : []
}

function getCarry(match: Match, attack: Attack, assist: Assist | null): PitchPosition[] {
  const pass = getLastPass(attack)
  return pass && isSameAssist(match, pass, assist) ? pass.carry : []
}

/** The assist as it is filled in now, with its place as seen on the screen. */
function getDraftAssist(match: Match, draft: EventDraft): Assist | null {
  const kind = getAssistKind(match, draft)
  if (kind === 'none') return { kind }
  const position = getAssistPosition(match, draft)
  if (kind !== 'pass' || !position) return null
  const playerNumber = typeof draft.assistPlayer === 'number' ? draft.assistPlayer : null
  return { kind, playerNumber, position }
}

/** Fills in the assist with the suggested pass. A player unknown there stays to be chosen. */
export function acceptAssistHint(draft: EventDraft, pass: LastPass): EventDraft {
  return {
    ...draft,
    assistKind: 'pass',
    assistPlayer: pass.playerNumber ?? draft.assistPlayer,
    assistPosition: pass.position,
    pickTarget: 'event',
  }
}

/** The last pass of a saved attack, when the goal that ends it has another assist. */
export function findDifferentPass(match: Match, attack: Attack): LastPass | null {
  const shot = findShotOfAttack(match.events, attack)
  const pass = shot?.result === 'goal' ? getLastPass(attack) : null
  return shot && pass && !isSameAssist(match, pass, shot.assist) ? pass : null
}

function isSameAssist({ pitch }: Match, pass: LastPass, assist: Assist | null): boolean {
  if (assist?.kind !== 'pass') return false
  const [a, b] = [toMeters(pass.position, pitch), toMeters(assist.position, pitch)]
  const isSamePlace = Math.hypot(a.x - b.x, a.y - b.y) <= SAME_PLACE_METERS
  return isSamePlace && (pass.playerNumber === null || pass.playerNumber === assist.playerNumber)
}
