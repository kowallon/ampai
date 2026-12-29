import { formatTime } from '../player/time'
import type { Attack, GameBreak, Half, Match } from './match'
import { getMatchMinute } from './matchMinute'

type MatchTimes = Pick<Match, 'halves' | 'halfMinutes' | 'breaks' | 'events' | 'attacks'>

/**
 * Checks a match as it would look after a change, before saving it.
 * Returns a message for the coach, or null when the times are correct.
 * Times that are not marked yet are not an error.
 */
export function findTimeProblem(match: MatchTimes): string | null {
  return (
    findHalfProblem(match.halves) ??
    findBreakProblem(match) ??
    findSavedEventProblem(match) ??
    findSavedAttackProblem(match)
  )
}

/** The second when the attack ends: of its shot, or its own. Null while it is still going on. */
export function getAttackEndSeconds(
  events: Match['events'],
  { end }: Pick<Attack, 'end'>,
): number | null {
  if (end?.kind !== 'shot') return end && end.seconds
  return events.find(({ id }) => id === end.shotId)?.seconds ?? null
}

/**
 * Checks the times of one attack, which must fit in one half without a break inside.
 * A break without an end is ignored for the same reason as with saved events.
 */
export function findAttackProblem(
  match: MatchTimes,
  attack: Pick<Attack, 'startSeconds' | 'end'>,
): string | null {
  const { startSeconds } = attack
  const start = formatTime(startSeconds)
  const startHalf = getMatchMinute(match, startSeconds)?.half
  if (!startHalf) return `Kluczowa akcja od ${start} zaczynałaby się poza połową.`

  const endSeconds = getAttackEndSeconds(match.events, attack) ?? startSeconds
  const end = formatTime(endSeconds)
  if (endSeconds < startSeconds) {
    return attack.end?.kind === 'shot'
      ? `Początek kluczowej akcji (${start}) nie może być po strzale (${end}).`
      : `Koniec kluczowej akcji (${end}) nie może być przed jej początkiem (${start}).`
  }
  if (getMatchMinute(match, endSeconds)?.half !== startHalf) {
    return `Kluczowa akcja od ${start} do ${end} nie mieści się w jednej połowie.`
  }
  // The first and last second of a break are still in play, so an attack may touch them.
  const around = match.breaks.find(
    (gameBreak) =>
      gameBreak.endSeconds !== null &&
      gameBreak.startSeconds < endSeconds &&
      gameBreak.endSeconds > startSeconds,
  )
  return around
    ? `Kluczowa akcja od ${start} zachodzi na przerwę w grze od ${formatTime(around.startSeconds)} do ${formatTime(around.endSeconds!)}.`
    : null
}

function findSavedAttackProblem(match: MatchTimes): string | null {
  for (const attack of match.attacks) {
    const problem = findAttackProblem(match, attack)
    if (problem) return problem
  }
  return null
}

/**
 * Checks the time of an event that is being added. Returns a message, or null when it fits.
 * The first and last second of a half or a break are still in play.
 */
export function findNewEventProblem(match: MatchTimes, seconds: number): string | null {
  if (!getMatchMinute(match, seconds)) {
    return 'W tym miejscu nagrania nie trwa żadna połowa. Przewiń nagranie albo popraw czas połowy.'
  }
  const around = match.breaks.find((gameBreak) => isInsideBreak(match, gameBreak, seconds))
  if (!around) return null
  const start = formatTime(around.startSeconds)
  return around.endSeconds === null
    ? `Trwa przerwa od ${start}. Najpierw ją zakończ.`
    : `W tym miejscu nagrania jest przerwa od ${start} do ${formatTime(around.endSeconds)}.`
}

/**
 * Saved events must stay in play after halves or breaks change. A break without an end is
 * ignored, so a missed break can be started before later events; its end checks them.
 */
function findSavedEventProblem(match: MatchTimes): string | null {
  for (const { seconds } of match.events) {
    const time = formatTime(seconds)
    if (!getMatchMinute(match, seconds)) {
      return `Zapisana akcja z ${time} znalazłaby się poza połową.`
    }
    const around = match.breaks.find(
      (gameBreak) => gameBreak.endSeconds !== null && isInsideBreak(match, gameBreak, seconds),
    )
    if (around) {
      return `Zapisana akcja z ${time} znalazłaby się w trakcie przerwy od ${formatTime(around.startSeconds)}.`
    }
  }
  return null
}

function isInsideBreak(match: MatchTimes, gameBreak: GameBreak, seconds: number): boolean {
  const { startSeconds, endSeconds } = gameBreak
  if (seconds <= startSeconds) return false
  if (endSeconds !== null) return seconds < endSeconds
  // Until its end is marked, a break lasts up to the next one, and never longer than its half.
  const isNextStarted = match.breaks.some(
    (other) => other.startSeconds > startSeconds && other.startSeconds <= seconds,
  )
  return !isNextStarted && isInsideOneHalf(match, { ...gameBreak, endSeconds: seconds })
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
