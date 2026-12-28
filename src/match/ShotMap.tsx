import type { Match, Shot, TeamSide } from './match'
import { sortEvents } from './matchEvents'
import { describeAction, describeMatchTime, getTeamName, SHOT_RESULT_LABELS } from './matchLabels'
import { Arrow, PitchDrawing } from './PitchDrawing'
import { toMeters } from './pitchPosition'

const MARKER_RADIUS = 1.1
/** From the least to the most important, so goals are drawn on top. */
const RESULTS: Shot['result'][] = ['missed', 'blocked', 'saved', 'own-goal', 'goal']

/**
 * All shots of one team in the match. Places are drawn exactly as saved, with the team
 * attacking right, so changing ends at half-time does not split the map in two.
 */
export function ShotMap({ match, side }: { match: Match; side: TeamSide }) {
  const shots = sortEvents(match.events).filter(
    (event): event is Shot => event.type === 'shot' && event.team === side,
  )
  const team = getTeamName(match, side)
  const groups = RESULTS.map((result) => ({
    result,
    shots: shots.filter((shot) => shot.result === result),
  })).filter((group) => group.shots.length > 0)
  const summary = groups
    .toReversed()
    .map((group) => `${SHOT_RESULT_LABELS[group.result]}: ${group.shots.length}`)
    .join(', ')

  return (
    <figure className="shot-map">
      <figcaption>{team} →</figcaption>
      <PitchDrawing
        size={match.pitch}
        label={`Mapa strzałów, ${team}: ${summary || 'brak strzałów'}`}
      >
        {/* Arrows are below all markers, so they never hide a shot. */}
        {shots.map((shot) => (
          <AssistArrow key={shot.id} match={match} shot={shot} />
        ))}
        {groups.flatMap((group) =>
          group.shots.map((shot) => {
            const { x, y } = toMeters(shot.position, match.pitch)
            return (
              <g key={shot.id} className="shot" transform={`translate(${x} ${y})`}>
                <title>
                  {`${describeMatchTime(match, shot.seconds)} · ${describeAction(match, shot)}`}
                </title>
                <ShotMarker result={shot.result} />
              </g>
            )
          }),
        )}
      </PitchDrawing>
      {shots.length === 0 ? (
        <p>Brak strzałów.</p>
      ) : (
        <ul className="legend">
          {groups.toReversed().map((group) => (
            <li key={group.result}>
              <svg className="legend-marker" viewBox="-2 -2 4 4" aria-hidden="true">
                <ShotMarker result={group.result} />
              </svg>
              {SHOT_RESULT_LABELS[group.result]}: {group.shots.length}
            </li>
          ))}
        </ul>
      )}
    </figure>
  )
}

function AssistArrow({ match, shot }: { match: Match; shot: Shot }) {
  if (shot.result !== 'goal' || shot.assist?.kind !== 'pass') return null
  const from = toMeters(shot.assist.position, match.pitch)
  return (
    <>
      <Arrow from={from} to={toMeters(shot.position, match.pitch)} markerRadius={MARKER_RADIUS} />
      <circle className="pitch-assist" cx={from.x} cy={from.y} r={0.6} />
    </>
  )
}

/** Every result has its own shape, so the map is readable in black and white too. */
function ShotMarker({ result }: { result: Shot['result'] }) {
  const r = MARKER_RADIUS
  const className = `shot-${result}`
  switch (result) {
    case 'goal':
      return <circle className={className} r={r} />
    case 'own-goal':
      return <path className={className} d={`M 0 ${-r * 1.3} L ${r * 1.3} 0 L 0 ${r * 1.3} L ${-r * 1.3} 0 Z`} />
    case 'saved':
      return <circle className={className} r={r * 0.85} />
    case 'blocked':
      return <rect className={className} x={-r * 0.8} y={-r * 0.8} width={r * 1.6} height={r * 1.6} />
    case 'missed':
      return <path className={className} d={`M ${-r * 0.8} ${-r * 0.8} L ${r * 0.8} ${r * 0.8} M ${-r * 0.8} ${r * 0.8} L ${r * 0.8} ${-r * 0.8}`} />
  }
}
