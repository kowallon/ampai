import type { TimeTexts } from './halfTimes'
import type { BreakReason, GameBreak, Match } from './match'
import { parseOptionalTime, type Parsed } from './matchFields'
import { getMatchMinute } from './matchMinute'
import { findTimeProblem } from './matchRules'

/** The rules allow only one break without an end. */
export function findRunningBreak(breaks: GameBreak[]): GameBreak | undefined {
  return breaks.find((gameBreak) => gameBreak.endSeconds === null)
}

/**
 * Ends the running break or starts a new one, depending on the saved match.
 * Returns the new list of breaks, or a message when the time does not fit.
 */
export function toggleBreak(match: Match, time: number, newId: string): Parsed<GameBreak[]> {
  const seconds = Math.floor(time)
  const running = findRunningBreak(match.breaks)
  // The general rules would ask to correct a break that does not exist yet.
  if (!running && !getMatchMinute(match, seconds)) {
    return {
      error:
        'W tym miejscu nagrania nie trwa żadna połowa. Ustaw najpierw jej początek i koniec.',
    }
  }

  const breaks = running
    ? match.breaks.map((item) => (item === running ? { ...item, endSeconds: seconds } : item))
    : [...match.breaks, { id: newId, startSeconds: seconds, endSeconds: null, reason: null }]
  const problem = findTimeProblem({ ...match, breaks })
  return problem ? { error: problem } : { value: breaks }
}

/** Reads the fields of one break. A text that is not a time leaves the saved value. */
export function readBreakTimes(gameBreak: GameBreak, texts: TimeTexts): GameBreak {
  const start = parseOptionalTime(texts.start)
  const end = parseOptionalTime(texts.end)
  return {
    ...gameBreak,
    // A break always has a start, so an empty field also leaves the saved one.
    startSeconds: 'error' in start ? gameBreak.startSeconds : (start.value ?? gameBreak.startSeconds),
    endSeconds: 'error' in end ? gameBreak.endSeconds : end.value,
  }
}

/** In the order of the recording. */
export function sortBreaks(breaks: GameBreak[]): GameBreak[] {
  return breaks.toSorted((a, b) => a.startSeconds - b.startSeconds)
}

export function isSameReason(a: BreakReason | null, b: BreakReason): boolean {
  if (a?.kind === 'timeout' && b.kind === 'timeout') return a.team === b.team
  return a?.kind === b.kind
}
