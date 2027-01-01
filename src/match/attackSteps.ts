import type { Attack, AttackStep, PitchPosition } from './match'

/** A step ready to be drawn. A recovery is only a sign, so both its places are the same. */
export type DrawnStep = {
  kind: AttackStep['kind']
  /** Order of the ball; null for a run without it. */
  number: number | null
  from: PitchPosition
  to: PitchPosition
}

type AttackPlaces = Pick<Attack, 'startPosition' | 'steps'>

/** Adds what the steps do not save: where each one starts and which one it is. */
export function getDrawnSteps({ startPosition, steps }: AttackPlaces): DrawnStep[] {
  if (!startPosition) return []
  let ball = startPosition
  let number = 0
  return steps.map((step) => {
    if (step.kind === 'run') return { kind: step.kind, number: null, from: step.from, to: step.to }
    const to = getStepEnd(step)
    const from = step.kind === 'recovery' ? to : ball
    ball = to
    number += 1
    return { kind: step.kind, number, from, to }
  })
}

export function getStepEnd(step: AttackStep): PitchPosition {
  return step.kind === 'recovery' ? step.at : step.to
}

/** Only a run uses its own start; the other steps start where the ball is. */
export function createStep(
  kind: AttackStep['kind'],
  from: PitchPosition,
  to: PitchPosition,
  playerNumber: number | null,
): AttackStep {
  if (kind === 'recovery') return { kind, at: to, playerNumber }
  if (kind === 'run') return { kind, from, to, playerNumber }
  return { kind, to, playerNumber }
}

export type LastPass = {
  playerNumber: number | null
  position: PitchPosition
  /** Where every later dribble started: first where the pass arrived. Empty without a dribble. */
  carry: PitchPosition[]
}

/**
 * Who made the last pass of the attack and from where. The ball may still be led to the shot,
 * but a pass before a recovery did not reach it.
 */
export function getLastPass(attack: AttackPlaces): LastPass | null {
  let last: LastPass | null = null
  for (const [index, { kind, from }] of getDrawnSteps(attack).entries()) {
    if (kind === 'recovery') last = null
    if (kind === 'ground-pass' || kind === 'high-pass') {
      last = { playerNumber: attack.steps[index]!.playerNumber, position: from, carry: [] }
    }
    if (kind === 'dribble' && last) last = { ...last, carry: [...last.carry, from] }
  }
  return last
}
