import { formatTime } from '../player/time'
import type { Half, Match } from './match'
import { parseOptionalTime } from './matchFields'

/** Shared by halves and breaks. */
type Times = Pick<Half, 'startSeconds' | 'endSeconds'>

/** What the coach sees in the time fields; it may be incorrect, so it is kept apart from the match. */
export type TimeTexts = { start: string; end: string }

export function formatTimes({
  startSeconds,
  endSeconds,
}: Times): TimeTexts {
  return {
    start: startSeconds === null ? '' : formatTime(startSeconds),
    end: endSeconds === null ? '' : formatTime(endSeconds),
  }
}

/** Reads the fields of one half. A text that is not a time leaves the saved value. */
export function readHalfTimes(half: Half, texts: TimeTexts): Half {
  const start = parseOptionalTime(texts.start)
  const end = parseOptionalTime(texts.end)
  return {
    ...half,
    startSeconds: 'error' in start ? half.startSeconds : start.value,
    endSeconds: 'error' in end ? half.endSeconds : end.value,
  }
}

export function hasSameTimes(a: Times, b: Times): boolean {
  return a.startSeconds === b.startSeconds && a.endSeconds === b.endSeconds
}

/** Teams change ends at half-time, so the first half also suggests the direction of the second. */
export function setDirection(
  [first, second]: Match['halves'],
  half: 1 | 2,
  homeAttacks: Half['homeAttacks'],
): Match['halves'] {
  if (half === 2) return [first, { ...second, homeAttacks }]
  return [
    { ...first, homeAttacks },
    { ...second, homeAttacks: homeAttacks === 'right' ? 'left' : 'right' },
  ]
}
