import { createAssist, findMissingAssist } from './assists'
import { findAttackOfShot } from './attacks'
import type {
  Assist,
  DangerousLoss,
  Match,
  MatchEvent,
  PitchPosition,
  SetPiece,
  Shot,
  TeamSide,
} from './match'
import { formatTime, parseTime } from '../player/time'
import { getLinkedIds } from './eventHints'
import { getScreenAssist, getScreenPosition } from './eventPlaces'
import type { Parsed } from './matchFields'
import { getMatchMinute } from './matchMinute'
import { findNewEventProblem } from './matchRules'
import { convertPosition } from './pitchPosition'
import { getAim, getAimHeight, getGoalkeeperHand } from './shotAim'

/**
 * An event that the coach is still describing or correcting. Null means "not chosen yet".
 * It is kept apart from the match, so the match never contains an incomplete event.
 */
export type EventDraft = {
  /** The saved event that is being corrected, or null when a new one is being added. */
  original: MatchEvent | null
  type: MatchEvent['type']
  /** Full second of the recording: from the moment the key was pressed, or the last correct one typed. */
  seconds: number
  /** What the coach sees in the time field; it may be incorrect. */
  timeText: string
  /** As seen on the screen; it is converted when the event is created. */
  position: PitchPosition | null
  team: TeamSide | null
  player: number | 'unknown' | null
  setPieceKind: SetPiece['kind'] | null
  // Separate, because the types have different results.
  shotResult: Shot['result'] | null
  setPieceResult: SetPiece['result'] | null
  lossResult: DangerousLoss['result'] | null
  note: string
  /** Events that the coach confirmed as linked: the set piece of a shot, or shots of a set piece. */
  linkedIds: string[]
  /** The attack that this shot ends, as confirmed by the coach. Read it with getLinkedAttack. */
  attackId: string | null
  /** The fields below matter only for a goal. Null means "not answered yet". */
  assistKind: Assist['kind'] | null
  assistPlayer: number | 'unknown' | null
  /** As seen on the screen, like position. */
  assistPosition: PitchPosition | null
  /** Saved in the same way. Read it with getAim, because it may not fit a changed result. */
  aim: Shot['aim']
  /** Read it with getAimHeight, for the same reason. */
  aimHeight: Shot['aimHeight']
  /** Read it with getGoalkeeperHand, which adds a suggestion. */
  goalkeeperHand: Shot['goalkeeperHand']
  /** Which place the next click on the pitch marks; read it with getPickTarget. */
  pickTarget: 'event' | 'assist'
}

/** A required part of an event that the coach has not given yet. */
export type MissingPart =
  | 'position'
  | 'team'
  | 'kind'
  | 'player'
  | 'result'
  | 'assist'
  | 'assist-player'
  | 'assist-position'

const MISSING_LABELS: Record<MissingPart, string> = {
  position: 'miejsce na boisku',
  team: 'drużyna',
  kind: 'rodzaj',
  player: 'zawodnik',
  result: 'wynik',
  assist: 'asysta',
  'assist-player': 'podający',
  'assist-position': 'miejsce podania',
}

/** Starts an event at the current time, or explains why there can be no event at this time. */
export function startDraft(
  match: Match,
  type: MatchEvent['type'],
  time: number,
): Parsed<EventDraft> {
  const seconds = Math.floor(time)
  const problem = findNewEventProblem(match, seconds)
  if (problem) return { error: problem }
  return {
    value: {
      original: null,
      type,
      seconds,
      timeText: formatTime(seconds),
      position: null,
      team: null,
      player: null,
      setPieceKind: null,
      shotResult: null,
      setPieceResult: null,
      lossResult: null,
      note: '',
      linkedIds: [],
      attackId: null,
      assistKind: null,
      assistPlayer: null,
      assistPosition: null,
      aim: null,
      aimHeight: null,
      goalkeeperHand: null,
      pickTarget: 'event',
    },
  }
}

/** Opens a saved event for correction. The match keeps the old version until the draft is saved. */
export function editEvent(match: Match, event: MatchEvent): EventDraft {
  const assist = event.type === 'shot' ? event.assist : null
  return {
    original: event,
    type: event.type,
    seconds: event.seconds,
    timeText: formatTime(event.seconds),
    position: getScreenPosition(match, event),
    team: event.team,
    player: getSavedPlayer(event),
    setPieceKind: event.type === 'set-piece' ? event.kind : null,
    shotResult: event.type === 'shot' ? event.result : null,
    setPieceResult: event.type === 'set-piece' ? event.result : null,
    lossResult: event.type === 'dangerous-loss' ? event.result : null,
    note: event.note,
    linkedIds: findSavedLinks(match.events, event),
    attackId: findAttackOfShot(match.attacks, event.id)?.id ?? null,
    assistKind: assist?.kind ?? null,
    assistPlayer: assist?.kind === 'pass' ? (assist.playerNumber ?? 'unknown') : null,
    assistPosition: getScreenAssist(match, event),
    aim: event.type === 'shot' ? event.aim : null,
    aimHeight: event.type === 'shot' ? event.aimHeight : null,
    goalkeeperHand: event.type === 'shot' ? event.goalkeeperHand : null,
    pickTarget: assist?.kind === 'pass' ? 'event' : 'assist',
  }
}

/** A text that is not a time stays visible, and the last correct second is kept. */
export function setDraftTime(draft: EventDraft, timeText: string): EventDraft {
  return { ...draft, timeText, seconds: parseTime(timeText) ?? draft.seconds }
}

/** Shirt numbers belong to one team, so only "unknown" survives a change of the team. */
export function setDraftTeam(draft: EventDraft, team: TeamSide): EventDraft {
  if (draft.team === team) return draft
  return {
    ...draft,
    team,
    player: draft.player === 'unknown' ? 'unknown' : null,
    assistPlayer: draft.assistPlayer === 'unknown' ? 'unknown' : null,
  }
}

/** What must still be filled in, in the order of the message shown to the coach. */
export function findMissingParts(match: Match, draft: EventDraft): MissingPart[] {
  const missing: MissingPart[] = []
  if (!draft.position) missing.push('position')
  if (!draft.team) missing.push('team')
  if (draft.type === 'set-piece') {
    if (!draft.setPieceKind) missing.push('kind')
  } else if (needsPlayer(draft) && !hasPlayer(match, draft)) {
    missing.push('player')
  }
  if (!getResult(draft)) missing.push('result')
  return [...missing, ...findMissingAssist(match, draft)]
}

/** Returns a message saying what is wrong or missing, or null when the event can be saved. */
export function findDraftProblem(match: Match, draft: EventDraft): string | null {
  if (parseTime(draft.timeText) === null) return 'Popraw czas akcji.'
  // The time of a saved event is already accepted. Checking it again could block its correction,
  // because a break without an end may start before events that are already saved.
  if (draft.seconds !== draft.original?.seconds) {
    // Halves and breaks may have changed since the key was pressed.
    const timeProblem = findNewEventProblem(match, draft.seconds)
    if (timeProblem) return timeProblem
  }

  const missing = findMissingParts(match, draft).map((part) => MISSING_LABELS[part])
  return missing.length > 0 ? `Brakuje: ${missing.join(', ')}.` : null
}

/**
 * Turns a complete draft into an event, or returns the message from findDraftProblem.
 * A corrected event keeps its own id; only a new one gets newId.
 */
export function createEvent(match: Match, draft: EventDraft, newId: string): Parsed<MatchEvent> {
  const problem = findDraftProblem(match, draft)
  if (problem) return { error: problem }

  // Nothing below can be null, because findDraftProblem has checked it.
  const team = draft.team!
  const { half } = getMatchMinute(match, draft.seconds)!
  const { original } = draft
  const toSaved = (position: PitchPosition) =>
    convertPosition(position, team, match.halves[half - 1]!)
  const base = {
    id: original?.id ?? newId,
    seconds: draft.seconds,
    team,
    position: toSaved(draft.position!),
    note: draft.note.trim(),
    source: original?.source ?? ('human' as const),
    approved: original?.approved ?? true,
    highlighted: original?.highlighted ?? false,
  }
  const playerNumber = draft.player === 'unknown' || !needsPlayer(draft) ? null : draft.player

  switch (draft.type) {
    case 'shot':
      return {
        value: {
          ...base,
          type: 'shot',
          playerNumber,
          result: draft.shotResult!,
          setPieceId: getLinkedIds(match, draft)[0] ?? null,
          assist: createAssist(match, draft, toSaved),
          aim: getAim(draft),
          aimHeight: getAimHeight(draft),
          goalkeeperHand: getGoalkeeperHand(match, draft),
        },
      }
    case 'set-piece':
      return {
        value: {
          ...base,
          type: 'set-piece',
          kind: draft.setPieceKind!,
          result: draft.setPieceResult!,
        },
      }
    case 'dangerous-loss':
      return {
        value: { ...base, type: 'dangerous-loss', playerNumber, result: draft.lossResult! },
      }
  }
}

/**
 * Adds the event, or replaces the saved one with the same id, and updates the events linked with it.
 * linkedIds come from getLinkedIds; the shots of a set piece that are not there lose their link.
 */
export function putEvent(
  events: MatchEvent[],
  event: MatchEvent,
  linkedIds: string[],
): MatchEvent[] {
  const isNew = !events.some(({ id }) => id === event.id)
  const next = events.map((saved): MatchEvent => {
    if (saved.id === event.id) return event
    if (saved.type === 'shot') {
      if (event.type === 'set-piece' && linkedIds.includes(saved.id)) {
        return { ...saved, setPieceId: event.id }
      }
      return withoutLink(saved, event.id)
    }
    // A set piece that led to a shot cannot have another result.
    const isSetPieceOfShot = event.type === 'shot' && event.setPieceId === saved.id
    return saved.type === 'set-piece' && isSetPieceOfShot ? { ...saved, result: 'shot' } : saved
  })
  return isNew ? [...next, event] : next
}

/** Shots that came from a removed set piece stay, only without the link. */
export function removeEvent(events: MatchEvent[], id: string): MatchEvent[] {
  return events.filter((event) => event.id !== id).map((event) => withoutLink(event, id))
}

/** What Z needs: the added event and the result that its set piece had before the link. */
export type AddedEvent = { id: string; setPieceResult: SetPiece['result'] | null }

/** Must be called with the events from before the new one was added. */
export function rememberAdded(events: MatchEvent[], event: MatchEvent): AddedEvent {
  const setPiece = event.type === 'shot' && events.find(({ id }) => id === event.setPieceId)
  return {
    id: event.id,
    setPieceResult: setPiece && setPiece.type === 'set-piece' ? setPiece.result : null,
  }
}

/** Removes the added event and gives its set piece the earlier result back. */
export function undoAdded(events: MatchEvent[], { id, setPieceResult }: AddedEvent): MatchEvent[] {
  const added = events.find((event) => event.id === id)
  const setPieceId = added?.type === 'shot' ? added.setPieceId : null
  const rest = removeEvent(events, id)
  // Another shot may have been linked in the meantime, and then the result is still true.
  const hasOtherShot = rest.some((event) => event.type === 'shot' && event.setPieceId === setPieceId)
  if (setPieceId === null || setPieceResult === null || hasOtherShot) return rest
  return rest.map((event) =>
    event.type === 'set-piece' && event.id === setPieceId
      ? { ...event, result: setPieceResult }
      : event,
  )
}

/** Chooses the event for the report, or takes it out. */
export function toggleHighlighted(events: MatchEvent[], id: string): MatchEvent[] {
  return events.map((event) =>
    event.id === id ? { ...event, highlighted: !event.highlighted } : event,
  )
}

/** Any goal of the team, also one scored by the other team into its own net. */
export function isGoal(event: MatchEvent): boolean {
  return event.type === 'shot' && (event.result === 'goal' || event.result === 'own-goal')
}

/** Events shown in the report: all goals and those chosen by the coach. */
export function getHighlights(events: MatchEvent[]): MatchEvent[] {
  return sortEvents(events.filter((event) => isGoal(event) || event.highlighted))
}

/** In the order of the recording; events from the same second stay in the order of adding. */
export function sortEvents(events: MatchEvent[]): MatchEvent[] {
  return events.toSorted((a, b) => a.seconds - b.seconds)
}

/**
 * Numbers that can be chosen in a draft. The number saved in the event stays available
 * even when it is no longer on the list of players.
 */
export function getPlayerNumbers(match: Match, { team, original }: EventDraft): number[] {
  if (!team) return []
  const numbers = match.teams[team].players.map(({ number }) => number)
  const saved = original && original.type !== 'set-piece' ? original.playerNumber : null
  const isMissing = saved !== null && original?.team === team && !numbers.includes(saved)
  return isMissing ? [...numbers, saved] : numbers
}

/** An own goal belongs to a player of the other team, so there is no number to choose. */
export function needsPlayer({ type, shotResult }: EventDraft): boolean {
  return type !== 'set-piece' && !(type === 'shot' && shotResult === 'own-goal')
}

/** For an own goal there is no answer yet, in case the coach changes it to another result. */
function getSavedPlayer(event: MatchEvent): EventDraft['player'] {
  if (event.type === 'set-piece' || event.result === 'own-goal') return null
  return event.playerNumber ?? 'unknown'
}

/** A number removed from the team in the meantime counts as not chosen. */
function hasPlayer(match: Match, draft: EventDraft): boolean {
  if (draft.player === 'unknown') return true
  return draft.player !== null && getPlayerNumbers(match, draft).includes(draft.player)
}

function findSavedLinks(events: MatchEvent[], event: MatchEvent): string[] {
  if (event.type === 'shot') return event.setPieceId === null ? [] : [event.setPieceId]
  return events
    .filter((other) => other.type === 'shot' && other.setPieceId === event.id)
    .map(({ id }) => id)
}

function withoutLink(event: MatchEvent, setPieceId: string): MatchEvent {
  return event.type === 'shot' && event.setPieceId === setPieceId
    ? { ...event, setPieceId: null }
    : event
}

function getResult(draft: EventDraft) {
  switch (draft.type) {
    case 'shot':
      return draft.shotResult
    case 'set-piece':
      return draft.setPieceResult
    case 'dangerous-loss':
      return draft.lossResult
  }
}
