import type { Ending, RivalSetPiece, RivalShot } from './rival'

type Tally<Value extends string> = {
  counts: Record<Value, number>
  /** Set pieces without the answer. */
  missing: number
}

/** Null as the number means that the coach did not know who took the shot. */
export type Shooter = { number: number | null; shots: number; goals: number }

export type SetPieceSummary = {
  setPieces: number
  /** Matches from which these set pieces come. */
  matches: number
  kinds: Tally<NonNullable<RivalSetPiece['kind']>>
  posts: Tally<NonNullable<RivalSetPiece['post']>>
  /** Every set piece is in exactly one of these counts. */
  endings: Tally<Ending['kind'] | 'own-goal'>
  /** With own goals of the defending team. */
  goals: number
  /** From the most shots. The unknown one is last. */
  shooters: Shooter[]
}

function getShot({ ending }: RivalSetPiece): RivalShot | null {
  return ending?.kind === 'shot' ? ending.shot : null
}

/** An own goal is not a shot of the rival. */
export function givesShot(setPiece: RivalSetPiece): boolean {
  const shot = getShot(setPiece)
  return shot !== null && shot.result !== 'own-goal'
}

/** An own goal of the defending team is a goal too. */
export function givesGoal(setPiece: RivalSetPiece): boolean {
  const result = getShot(setPiece)?.result
  return result === 'goal' || result === 'own-goal'
}

export function summarizeSetPieces(setPieces: RivalSetPiece[]): SetPieceSummary {
  return {
    setPieces: setPieces.length,
    matches: new Set(setPieces.map(({ matchId }) => matchId)).size,
    kinds: tally(
      { corner: 0, 'free-kick': 0, 'kick-in': 0 },
      setPieces.map(({ kind }) => kind),
    ),
    posts: tally(
      { near: 0, far: 0 },
      setPieces.map(({ post }) => post),
    ),
    endings: tally(
      { shot: 0, 'own-goal': 0, kept: 0, lost: 0 },
      setPieces.map((setPiece) =>
        getShot(setPiece)?.result === 'own-goal' ? 'own-goal' : (setPiece.ending?.kind ?? null),
      ),
    ),
    goals: setPieces.filter(givesGoal).length,
    shooters: getShooters(setPieces),
  }
}

function tally<Value extends string>(
  zeros: Record<Value, number>,
  answers: (Value | null)[],
): Tally<Value> {
  const counts = { ...zeros }
  let missing = 0
  for (const answer of answers) {
    if (answer === null) missing += 1
    else counts[answer] += 1
  }
  return { counts, missing }
}

function getShooters(setPieces: RivalSetPiece[]): Shooter[] {
  const shooters = new Map<number | null, Shooter>()
  for (const setPiece of setPieces.filter(givesShot)) {
    const { playerNumber: number, result } = getShot(setPiece)!
    const { shots, goals } = shooters.get(number) ?? { shots: 0, goals: 0 }
    shooters.set(number, {
      number,
      shots: shots + 1,
      goals: goals + (result === 'goal' ? 1 : 0),
    })
  }
  return [...shooters.values()].sort(
    (a, b) =>
      Number(a.number === null) - Number(b.number === null) ||
      b.shots - a.shots ||
      b.goals - a.goals ||
      (a.number ?? 0) - (b.number ?? 0),
  )
}
