import { getLinkedIds } from './eventHints'
import { getScreenPosition } from './eventPlaces'
import type { Assist, Match, PitchPosition, SetPiece } from './match'
import type { EventDraft, MissingPart } from './matchEvents'

/** For now only goals are asked about; the data allows an assist in every shot. */
export function needsAssist({ type, shotResult }: EventDraft): boolean {
  return type === 'shot' && shotResult === 'goal'
}

/** The coach's answer. Until there is one, a goal from a penalty counts as having no assist. */
export function getAssistKind(match: Match, draft: EventDraft): Assist['kind'] | null {
  if (!needsAssist(draft)) return null
  if (draft.assistKind) return draft.assistKind
  return getLinkedSetPiece(match, draft)?.kind === 'penalty' ? 'none' : null
}

/**
 * The place of the pass as seen on the screen. Until the coach marks it, the place of the linked
 * set piece is suggested. It is not kept in the draft, so it disappears together with the link.
 */
export function getAssistPosition(match: Match, draft: EventDraft): PitchPosition | null {
  if (getAssistKind(match, draft) !== 'pass') return null
  if (draft.assistPosition) return draft.assistPosition
  const setPiece = getLinkedSetPiece(match, draft)
  return setPiece && getScreenPosition(match, setPiece)
}

/** What the next click on the pitch marks. */
export function getPickTarget(draft: EventDraft): EventDraft['pickTarget'] {
  return needsAssist(draft) && draft.assistKind === 'pass' ? draft.pickTarget : 'event'
}

/** Saves a click on the pitch. After the shot, the next click marks the pass if it is missing. */
export function pickPlace(draft: EventDraft, position: PitchPosition): EventDraft {
  if (getPickTarget(draft) === 'assist') return { ...draft, assistPosition: position }
  return { ...draft, position, pickTarget: draft.assistPosition ? 'event' : 'assist' }
}

/** Numbers that can be chosen as the passing player: the whole team without the scorer. */
export function getAssistNumbers(match: Match, { team, player, original }: EventDraft): number[] {
  if (!team) return []
  const numbers = match.teams[team].players.map(({ number }) => number)
  // The saved number stays available even when it is no longer on the list of players.
  if (original?.type === 'shot' && original.team === team && original.assist?.kind === 'pass') {
    const saved = original.assist.playerNumber
    if (saved !== null && !numbers.includes(saved)) numbers.push(saved)
  }
  return numbers.filter((number) => number !== player)
}

/** The missing parts of the assist, without which the goal cannot be saved. */
export function findMissingAssist(match: Match, draft: EventDraft): MissingPart[] {
  if (!needsAssist(draft)) return []
  const kind = getAssistKind(match, draft)
  if (kind === 'none') return []
  if (kind === null) return isAssistRequired(draft) ? ['assist'] : []

  const missing: MissingPart[] = []
  const { assistPlayer } = draft
  const hasPlayer =
    assistPlayer === 'unknown' ||
    (assistPlayer !== null && getAssistNumbers(match, draft).includes(assistPlayer))
  if (!hasPlayer) missing.push('assist-player')
  if (!getAssistPosition(match, draft)) missing.push('assist-position')
  return missing
}

/** Creates the assist of a draft in which nothing is missing. */
export function createAssist(
  match: Match,
  draft: EventDraft,
  toSaved: (position: PitchPosition) => PitchPosition,
): Assist | null {
  const kind = getAssistKind(match, draft)
  if (kind !== 'pass') return kind && { kind }
  return {
    kind,
    playerNumber: draft.assistPlayer === 'unknown' ? null : draft.assistPlayer,
    position: toSaved(getAssistPosition(match, draft)!),
  }
}

/** A goal saved before assists existed can be corrected without answering the question. */
export function isAssistRequired(draft: EventDraft): boolean {
  const { original } = draft
  const isOldGoal =
    original?.type === 'shot' && original.result === 'goal' && original.assist === null
  return needsAssist(draft) && !isOldGoal
}

function getLinkedSetPiece(match: Match, draft: EventDraft): SetPiece | null {
  const [linkedId] = getLinkedIds(match, draft)
  const linked = match.events.find(({ id }) => id === linkedId)
  return linked?.type === 'set-piece' ? linked : null
}
