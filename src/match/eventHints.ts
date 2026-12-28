import type { GameBreak, Match, MatchEvent, SetPiece, Shot } from './match'
import type { EventDraft } from './matchEvents'
import { getMatchMinute } from './matchMinute'

/** The longest time from a set piece to a shot that may have come from it. */
const LINK_SECONDS = 10
/** Broadcasts show replays, so the same event is easy to add twice. */
const SIMILAR_SECONDS = 30

/** Only what decides whether two events may belong together. */
type Moment = Pick<MatchEvent, 'team' | 'seconds'>

/**
 * Events that the draft can be linked with: set pieces for a shot, shots for a set piece.
 * Contains new suggestions and the links that are already saved, so they can be removed.
 */
export function getLinkOptions(match: Match, draft: EventDraft): (Shot | SetPiece)[] {
  const { original, team, seconds, type } = draft
  if (!team || type === 'dangerous-loss') return []
  const moment = { team, seconds }
  const others = match.events.filter(({ id }) => id !== original?.id)
  const setPieces = others.filter((event) => event.type === 'set-piece')

  if (type === 'shot') {
    const savedId = original?.type === 'shot' ? original.setPieceId : null
    return setPieces.filter((setPiece) =>
      setPiece.id === savedId
        ? isPossible(setPiece, moment)
        : isSuggested(match, setPieces, setPiece, moment),
    )
  }
  return others
    .filter((event) => event.type === 'shot')
    .filter((shot) => {
      if (shot.setPieceId === null) return isSuggested(match, setPieces, moment, shot)
      return shot.setPieceId === original?.id && isPossible(moment, shot)
    })
}

/** Confirmed links that still make sense after later changes of the type, team or time. */
export function getLinkedIds(match: Match, draft: EventDraft): string[] {
  return getLinkOptions(match, draft)
    .map(({ id }) => id)
    .filter((id) => draft.linkedIds.includes(id))
}

/** Saves the coach's answer in the draft. Nothing is linked without it. */
export function setDraftLink(draft: EventDraft, id: string, isLinked: boolean): EventDraft {
  if (!isLinked) return { ...draft, linkedIds: draft.linkedIds.filter((linked) => linked !== id) }
  // A shot comes from one set piece, but one set piece can give a shot and a rebound.
  if (draft.type === 'shot') return { ...draft, linkedIds: [id] }
  return { ...draft, linkedIds: [...draft.linkedIds, id], setPieceResult: 'shot' }
}

/** Saved events that may be the same action, seen again in a replay. */
export function findSimilarEvents(match: Match, draft: EventDraft): MatchEvent[] {
  return match.events.filter(
    (event) =>
      event.id !== draft.original?.id &&
      event.type === draft.type &&
      event.team === draft.team &&
      (event.type !== 'set-piece' || event.kind === draft.setPieceKind) &&
      Math.abs(event.seconds - draft.seconds) <= SIMILAR_SECONDS,
  )
}

/** The least that every link needs. A saved link is not questioned further. */
function isPossible(setPiece: Moment, shot: Moment): boolean {
  return setPiece.team === shot.team && setPiece.seconds <= shot.seconds
}

function isSuggested(match: Match, setPieces: SetPiece[], setPiece: Moment, shot: Moment): boolean {
  return (
    isPossible(setPiece, shot) &&
    shot.seconds - setPiece.seconds <= LINK_SECONDS &&
    getMatchMinute(match, setPiece.seconds)?.half === getMatchMinute(match, shot.seconds)?.half &&
    !match.breaks.some((gameBreak) => isBetween(gameBreak, setPiece, shot)) &&
    // The shot comes from the last set piece before it.
    !setPieces.some((other) => other.seconds > setPiece.seconds && isPossible(other, shot))
  )
}

/** The first and last second of a break are still in play, so they can hold either event. */
function isBetween({ startSeconds, endSeconds }: GameBreak, before: Moment, after: Moment): boolean {
  return before.seconds <= startSeconds && (endSeconds ?? startSeconds + 1) <= after.seconds
}
