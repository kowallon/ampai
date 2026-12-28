import { formatTime } from '../player/time'
import type { GameBreak, Half, Match } from './match'
import { getMatchMinute } from './matchMinute'

type MatchTimes = Pick<Match, 'halves' | 'halfMinutes' | 'breaks'>

/**
 * Checks a match as it would look after a change, before saving it.
 * Returns a message for the coach, or null when the times are correct.
 * Times that are not marked yet are not an error.
 */
export function findTimeProblem(match: MatchTimes): string | null {
  return findHalfProblem(match.halves) ?? findBreakProblem(match)
}

function findHalfProblem([first, second]: Match['halves']): string | null {
  if (endsTooEarly(first)) return 'Koniec 1. połowy musi być później niż jej początek.'
  if (endsTooEarly(second)) return 'Koniec 2. połowy musi być później niż jej początek.'

  const firstLatest = first.endSeconds ?? first.startSeconds
  const secondEarliest = second.startSeconds ?? second.endSeconds
  if (firstLatest !== null && secondEarliest !== null && secondEarliest <= firstLatest) {
    return '2. połowa musi być w całości po 1. połowie.'
  }
  return null
}

function findBreakProblem(match: MatchTimes): string | null {
  const breaks = match.breaks.toSorted((a, b) => a.startSeconds - b.startSeconds)
  const [open, secondOpen] = breaks.filter(({ endSeconds }) => endSeconds === null)
  if (open && secondOpen) {
    return `Przerwy od ${formatTime(open.startSeconds)} i od ${formatTime(secondOpen.startSeconds)} nie mają końca. Ustaw najpierw koniec jednej z nich.`
  }

  for (const [index, gameBreak] of breaks.entries()) {
    const start = formatTime(gameBreak.startSeconds)
    if (endsTooEarly(gameBreak)) {
      return `Koniec przerwy od ${start} musi być później niż jej początek.`
    }
    if (!isInsideOneHalf(match, gameBreak)) {
      return `Przerwa od ${start} wychodzi poza połowę. Popraw czas przerwy albo połowy.`
    }

    const previous = breaks[index - 1]
    // Until its end is marked, a break lasts up to the start of the next one, at least a second.
    if (previous && gameBreak.startSeconds < (previous.endSeconds ?? previous.startSeconds + 1)) {
      return `Przerwy od ${formatTime(previous.startSeconds)} i od ${start} nakładają się na siebie.`
    }
  }
  return null
}

function endsTooEarly({ startSeconds, endSeconds }: Half | GameBreak): boolean {
  return startSeconds !== null && endSeconds !== null && endSeconds <= startSeconds
}

function isInsideOneHalf(match: MatchTimes, { startSeconds, endSeconds }: GameBreak): boolean {
  const startHalf = getMatchMinute(match, startSeconds)?.half
  const endHalf = getMatchMinute(match, endSeconds ?? startSeconds)?.half
  return startHalf !== undefined && startHalf === endHalf
}
