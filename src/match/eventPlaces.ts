import type { Match, MatchEvent, PitchPosition, TeamSide } from './match'
import { getMatchMinute } from './matchMinute'
import { convertPosition } from './pitchPosition'
import { getAimPosition } from './shotAim'

/** The place of a saved event as seen on the recording, in the half when it happened. */
export function getScreenPosition(match: Match, event: MatchEvent): PitchPosition {
  return moveToScreen(match, event).position
}

/** The place of the assist as seen on the recording, or null when there is none to show. */
export function getScreenAssist(match: Match, event: MatchEvent): PitchPosition | null {
  const moved = moveToScreen(match, event)
  return moved.type === 'shot' && moved.assist?.kind === 'pass' ? moved.assist.position : null
}

/**
 * Where the shot crossed the goal line, as seen on the recording. The saved aim never turns;
 * only the goal is on the other side of the screen. Null when there is no line to show.
 */
export function getScreenAim(
  match: Match,
  shot: { aim: number | null; team: TeamSide | null; seconds: number },
): PitchPosition | null {
  const homeAttacks = getHomeDirection(match, shot.seconds)
  if (shot.aim === null || !shot.team || !homeAttacks) return null
  return convertPosition(getAimPosition(shot.aim, match.pitch), shot.team, { homeAttacks })
}

/**
 * Changes the halves and keeps every event where it was clicked on the screen.
 * When the direction of attack at the time of an event changes, its saved places must turn too.
 */
export function changeHalves(match: Match, halves: Match['halves']): Match {
  const next = { ...match, halves }
  return {
    ...next,
    events: match.events.map((event) => {
      const before = getHomeDirection(match, event.seconds)
      const after = getHomeDirection(next, event.seconds)
      if (!before || !after || before === after) return event
      return movePlaces(moveToScreen(match, event), (position) =>
        convertPosition(position, event.team, { homeAttacks: after }),
      )
    }),
  }
}

function moveToScreen(match: Match, event: MatchEvent): MatchEvent {
  const homeAttacks = getHomeDirection(match, event.seconds)
  if (!homeAttacks) return event
  return movePlaces(event, (position) => convertPosition(position, event.team, { homeAttacks }))
}

/** Every place in an event must be moved here, so the shot and its assist never separate. */
function movePlaces(
  event: MatchEvent,
  move: (position: PitchPosition) => PitchPosition,
): MatchEvent {
  const moved = { ...event, position: move(event.position) }
  if (moved.type !== 'shot' || moved.assist?.kind !== 'pass') return moved
  return { ...moved, assist: { ...moved.assist, position: move(moved.assist.position) } }
}

function getHomeDirection(match: Match, seconds: number) {
  const minute = getMatchMinute(match, seconds)
  return minute && match.halves[minute.half - 1]!.homeAttacks
}
