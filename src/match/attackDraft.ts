import { formatTime, parseTime } from '../player/time'
import { findAttackOfShot, findShotOfAttack } from './attacks'
import { createStep, getDrawnSteps, getStepEnd } from './attackSteps'
import { convertAttack } from './eventPlaces'
import type {
  Attack,
  AttackEnd,
  AttackStep,
  Match,
  PitchPosition,
  Shot,
  TeamSide,
} from './match'
import { sortEvents } from './matchEvents'
import type { Parsed } from './matchFields'
import { findAttackProblem, findNewEventProblem } from './matchRules'

/** An attack usually ends with one of the first shots after its start. */
const SHOWN_SHOTS = 3

/**
 * An attack that the coach is describing. All its places are as seen on the screen.
 * Unlike an event, it can be saved with parts missing.
 */
export type AttackDraft = Pick<
  Attack,
  'team' | 'startKind' | 'startPosition' | 'attackType' | 'steps' | 'note'
> & {
  /** Null when the attack is being added to a saved shot. */
  original: Attack | null
  /** What the coach sees in the time fields; it may be incorrect. */
  startText: string
  endText: string
  endKind: AttackEnd['kind'] | 'running'
  shotId: string | null
  endReason: Extract<AttackEnd, { kind: 'no-shot' }>['reason']
  /** What the next click on the pitch marks; read it with getAttackPick. */
  pickTarget: AttackPick
  /** The first of the two clicks of a run without the ball. */
  runFrom: PitchPosition | null
  /** The step that the next click changes. Null means that it adds a new one. */
  correctedIndex: number | null
}

export type AttackPick = 'start' | AttackStep['kind']

/** The most common step, so drawing can start without choosing anything. */
const NO_DRAWING = { pickTarget: 'ground-pass', runFrom: null, correctedIndex: null } as const

export function editAttack(match: Match, attack: Attack): AttackDraft {
  const { team, startKind, startPosition, attackType, steps, note } = convertAttack(match, attack)
  const { end } = attack
  return {
    original: attack,
    team,
    startKind,
    startPosition,
    attackType,
    steps,
    note,
    startText: formatTime(attack.startSeconds),
    endText: end?.kind === 'no-shot' ? formatTime(end.seconds) : '',
    endKind: end?.kind ?? 'running',
    shotId: end?.kind === 'shot' ? end.shotId : null,
    endReason: end?.kind === 'no-shot' ? end.reason : null,
    ...NO_DRAWING,
  }
}

/** Adds an attack to a saved shot. The coach still has to find its start on the recording. */
export function startAttackOfShot(shot: Shot): AttackDraft {
  return {
    original: null,
    team: shot.team,
    startKind: null,
    startPosition: null,
    attackType: null,
    steps: [],
    note: '',
    startText: '',
    endText: '',
    endKind: 'shot',
    shotId: shot.id,
    endReason: null,
    ...NO_DRAWING,
  }
}

/** A second of the attack, which decides about the half shown on the pitch. */
export function getDraftSeconds(match: Match, draft: AttackDraft): number | null {
  return (
    parseTime(draft.startText) ??
    draft.original?.startSeconds ??
    match.events.find(({ id }) => id === draft.shotId)?.seconds ??
    null
  )
}

/** Shirt numbers and the shot belong to one team, so they do not survive a change of the team. */
export function setAttackTeam(match: Match, draft: AttackDraft, team: TeamSide): AttackDraft {
  if (draft.team === team) return draft
  const shot = match.events.find(({ id }) => id === draft.shotId)
  return {
    ...draft,
    team,
    shotId: shot?.team === team ? shot.id : null,
    steps: draft.steps.map((step) => ({ ...step, playerNumber: null })),
  }
}

/** The shot also says which team attacks. */
export function setAttackShot(match: Match, draft: AttackDraft, shotId: string): AttackDraft {
  const shot = match.events.find(({ id }) => id === shotId)
  return shot ? { ...setAttackTeam(match, draft, shot.team), shotId } : draft
}

/** Shots that may end this attack: the nearest ones after its start, and the chosen one. */
export function getShotOptions(match: Match, draft: AttackDraft): Shot[] {
  const startSeconds = parseTime(draft.startText)
  const possible = sortEvents(match.events)
    .filter((event) => event.type === 'shot')
    .filter((shot) => {
      if (shot.id === draft.shotId) return true
      const owner = findAttackOfShot(match.attacks, shot.id)
      if (owner && owner.id !== draft.original?.id) return false
      if (draft.team && shot.team !== draft.team) return false
      const end = { kind: 'shot', shotId: shot.id } as const
      return startSeconds !== null && !findAttackProblem(match, { startSeconds, end })
    })
  return possible.filter((shot, index) => index < SHOWN_SHOTS || shot.id === draft.shotId)
}

export type MissingAttackPart = 'start' | 'team' | 'shot' | 'end'

/** Most answers can wait, but without the team nobody knows which way the drawn attack went. */
export function isTeamRequired({ startPosition, endKind, shotId }: AttackDraft): boolean {
  return startPosition !== null || (endKind === 'shot' && shotId !== null)
}

/** Required parts that are still empty. An incorrect time has its own message. */
export function findMissingAttackParts(draft: AttackDraft): MissingAttackPart[] {
  const missing: MissingAttackPart[] = []
  if (draft.startText.trim() === '') missing.push('start')
  if (!draft.team && isTeamRequired(draft)) missing.push('team')
  if (draft.endKind === 'shot' && !draft.shotId) missing.push('shot')
  if (draft.endKind === 'no-shot' && draft.endText.trim() === '') missing.push('end')
  return missing
}

/** Turns the draft into an attack, or returns a message for the coach. */
export function createAttack(match: Match, draft: AttackDraft, newId: string): Parsed<Attack> {
  const { original, team, startKind, startPosition, attackType, steps, note } = draft
  const startSeconds = parseTime(draft.startText)
  if (startSeconds === null) return { error: 'Ustaw początek kluczowej akcji.' }
  const end = readEnd(draft)
  if ('error' in end) return end
  if (!team && startPosition) {
    return { error: 'Wybierz drużynę. Bez niej nie wiadomo, w którą stronę szła akcja.' }
  }
  if (draft.runFrom) {
    return { error: 'Ruch bez piłki nie ma końca. Kliknij go na boisku albo wybierz „Cofnij krok”.' }
  }
  const shot = findShotOfAttack(match.events, { end: end.value })
  if (shot && shot.team !== team) return { error: 'Ten strzał oddała druga drużyna.' }

  const times = { startSeconds, end: end.value }
  const problem =
    // Unchanged times are already accepted, as in the correction of an event.
    (startSeconds === original?.startSeconds ? null : findNewEventProblem(match, startSeconds)) ??
    findAttackProblem(match, times) ??
    findEndProblem(match, end.value, original)
  if (problem) return { error: problem }

  return {
    value: convertAttack(match, {
      ...times,
      id: original?.id ?? newId,
      team,
      startKind,
      startPosition,
      attackType,
      steps,
      note: note.trim(),
      source: original?.source ?? 'human',
      approved: original?.approved ?? true,
    }),
  }
}

/** Marks the start of the attack on the pitch. */
export function pickStart(draft: AttackDraft, startPosition: PitchPosition): AttackDraft {
  return { ...draft, startPosition }
}

/** Every step starts where the ball is, so the start of the attack always comes first. */
export function getAttackPick({ startPosition, pickTarget }: AttackDraft): AttackPick {
  return startPosition ? pickTarget : 'start'
}

/** Chooses what the next click marks. While a step is being corrected, it changes its kind. */
export function setAttackPick(draft: AttackDraft, pickTarget: AttackPick): AttackDraft {
  const { correctedIndex: index, steps } = draft
  const next = { ...draft, pickTarget, runFrom: null }
  if (index === null) return next
  if (pickTarget === 'start') return { ...next, correctedIndex: null }
  const step = steps[index]!
  if (step.kind === pickTarget) return next
  const ball = getBallPlace(draft, index)
  const changed = createStep(pickTarget, ball, getStepEnd(step), step.playerNumber)
  return { ...next, steps: steps.with(index, changed) }
}

/** Uses a click on the pitch: marks the start, adds a step or changes the corrected one. */
export function pickAttackPlace(draft: AttackDraft, position: PitchPosition): AttackDraft {
  const target = getAttackPick(draft)
  if (target === 'start') return { ...pickStart(draft, position), ...NO_DRAWING }
  if (target === 'run' && !draft.runFrom) return { ...draft, runFrom: position }

  const { correctedIndex: index, steps } = draft
  const playerNumber = index === null ? null : steps[index]!.playerNumber
  const step = createStep(target, draft.runFrom ?? position, position, playerNumber)
  return {
    ...draft,
    runFrom: null,
    steps: index === null ? [...steps, step] : steps.with(index, step),
  }
}

/** Takes back the last click that drew something. */
export function undoStep(draft: AttackDraft): AttackDraft {
  if (draft.runFrom) return { ...draft, runFrom: null }
  return { ...draft, steps: draft.steps.slice(0, -1), correctedIndex: null }
}

export function correctStep(draft: AttackDraft, index: number): AttackDraft {
  return {
    ...draft,
    correctedIndex: index,
    pickTarget: draft.steps[index]!.kind,
    runFrom: null,
  }
}

export function finishCorrection(draft: AttackDraft): AttackDraft {
  return { ...draft, correctedIndex: null, runFrom: null }
}

/** The next step then starts where the previous one ends, because its start is not saved. */
export function removeStep(draft: AttackDraft, index: number): AttackDraft {
  return finishCorrection({ ...draft, steps: draft.steps.toSpliced(index, 1) })
}

/** The step that the question about the player is about: the corrected or the last one. */
export function getDescribedStep({ steps, correctedIndex }: AttackDraft): number | null {
  return correctedIndex ?? (steps.length > 0 ? steps.length - 1 : null)
}

/** The second choice of the same number takes it back, because the player is not required. */
export function setStepPlayer(draft: AttackDraft, playerNumber: number): AttackDraft {
  const index = getDescribedStep(draft)
  if (index === null) return draft
  const step = draft.steps[index]!
  const next = step.playerNumber === playerNumber ? null : playerNumber
  return { ...draft, steps: draft.steps.with(index, { ...step, playerNumber: next }) }
}

/** The saved number stays available even when it is no longer on the list of players. */
export function getStepPlayerNumbers(match: Match, draft: AttackDraft): number[] {
  const index = getDescribedStep(draft)
  if (index === null || !draft.team) return []
  const numbers = match.teams[draft.team].players.map(({ number }) => number)
  const saved = draft.steps[index]!.playerNumber
  return saved === null || numbers.includes(saved) ? numbers : [...numbers, saved]
}

/** Where the ball is just before the step. */
function getBallPlace({ startPosition, steps }: AttackDraft, index: number): PitchPosition {
  const before = getDrawnSteps({ startPosition, steps: steps.slice(0, index) })
  return before.findLast(({ kind }) => kind !== 'run')?.to ?? startPosition!
}

function readEnd({ endKind, endText, endReason, shotId }: AttackDraft): Parsed<AttackEnd | null> {
  if (endKind === 'running') return { value: null }
  if (endKind === 'shot') {
    return shotId ? { value: { kind: 'shot', shotId } } : { error: 'Wybierz strzał z listy.' }
  }
  const seconds = parseTime(endText)
  return seconds === null
    ? { error: 'Ustaw koniec kluczowej akcji.' }
    : { value: { kind: 'no-shot', seconds, reason: endReason } }
}

/** A new end cannot be inside a break that is still going on. The shot has its own checks. */
function findEndProblem(match: Match, end: AttackEnd | null, original: Attack | null) {
  if (end?.kind !== 'no-shot') return null
  const saved = original?.end?.kind === 'no-shot' ? original.end.seconds : null
  return end.seconds === saved ? null : findNewEventProblem(match, end.seconds)
}
