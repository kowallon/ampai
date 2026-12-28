import type { Half, Match } from './match'

export type MatchMinute = {
  half: 1 | 2
  minute: number
  /** Minute of added time, e.g. 2 in "25+2"; null during regular time. */
  added: number | null
}

/**
 * Converts a second of the recording to a match minute. Returns null outside both halves.
 * Breaks are ignored on purpose: the match clock keeps running during them.
 */
export function getMatchMinute(
  { halves, halfMinutes }: Pick<Match, 'halves' | 'halfMinutes'>,
  seconds: number,
): MatchMinute | null {
  const [first, second] = halves
  // Until the coach marks the end of the first half, it lasts up to the start of the second one.
  const isSecond = second.startSeconds !== null && seconds >= second.startSeconds
  const elapsed = getElapsedSeconds(isSecond ? second : first, seconds)
  if (elapsed === null) return null

  const half = isSecond ? 2 : 1
  // 12:10 on the clock is the 13th minute.
  const minuteOfHalf = Math.floor(elapsed / 60) + 1
  const minutesBefore = isSecond ? halfMinutes : 0

  return minuteOfHalf <= halfMinutes
    ? { half, minute: minutesBefore + minuteOfHalf, added: null }
    : { half, minute: minutesBefore + halfMinutes, added: minuteOfHalf - halfMinutes }
}

/** "13" or "25+2" */
export function formatMatchMinute({ minute, added }: MatchMinute): string {
  return added === null ? String(minute) : `${minute}+${added}`
}

/** The last second still belongs to the half. */
function getElapsedSeconds({ startSeconds, endSeconds }: Half, seconds: number): number | null {
  if (startSeconds === null || seconds < startSeconds) return null
  if (endSeconds !== null && seconds > endSeconds) return null
  return seconds - startSeconds
}

/**
 * The half whose directions of attack are shown on the pitch, also outside the game:
 * before the match it is the first one, and from the end of the first half the second one.
 */
export function getShownHalf([first, second]: Match['halves'], seconds: number): 1 | 2 {
  if (second.startSeconds !== null && seconds >= second.startSeconds) return 2
  return first.endSeconds !== null && seconds > first.endSeconds ? 2 : 1
}
