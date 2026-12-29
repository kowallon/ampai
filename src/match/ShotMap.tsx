import type { Match, Shot, TeamSide } from './match'
import {
  describeAction,
  describeMatchTime,
  getTeamName,
  LANE_LABELS,
  SHOT_RESULT_LABELS,
  ZONE_LABELS,
} from './matchLabels'
import { Arrow, PitchDrawing, ShotLine } from './PitchDrawing'
import { toMeters } from './pitchPosition'
import { getAimPosition } from './shotAim'
import { LANES, SECTOR_BORDERS, ZONES } from './statistics'

export const SHOT_MARKER_RADIUS = 1.1
/** From the least to the most important, so goals are drawn on top. */
const RESULTS: Shot['result'][] = ['missed', 'blocked', 'saved', 'own-goal', 'goal']

type ShotMapProps = {
  match: Match
  side: TeamSide
  /** Shots of this team that fit the chosen view, in the order of the recording. */
  shots: Shot[]
  /** False when the team has shots, but the view may hide them. */
  showsAll: boolean
  onShow: (shot: Shot) => void
}

/**
 * Shots of one team in the match. Places are drawn exactly as saved, with the team
 * attacking right, so changing ends at half-time does not split the map in two.
 */
export function ShotMap({ match, side, shots, showsAll, onShow }: ShotMapProps) {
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
        leftMargin={4.5}
        label={`Mapa strzałów, ${team}: ${summary || 'brak strzałów'}`}
      >
        <Zones size={match.pitch} />
        {shots.map(
          (shot) =>
            shot.aim !== null && (
              <ShotLine
                key={shot.id}
                from={toMeters(shot.position, match.pitch)}
                to={toMeters(getAimPosition(shot.aim, match.pitch), match.pitch)}
              />
            ),
        )}
        {/* Arrows are below all markers, so they never hide a shot. */}
        {shots.map((shot) => (
          <AssistArrow key={shot.id} match={match} shot={shot} />
        ))}
        {groups.flatMap((group) =>
          group.shots.map((shot) => {
            const { x, y } = toMeters(shot.position, match.pitch)
            return (
              <g
                key={shot.id}
                className="shot"
                transform={`translate(${x} ${y})`}
                onClick={() => onShow(shot)}
              >
                <title>
                  {`${describeMatchTime(match, shot.seconds)} · ${describeAction(match, shot)}`}
                </title>
                {/* Easier to hit than the marker itself, especially with a finger. */}
                <circle className="shot-target" r={SHOT_MARKER_RADIUS * 1.6} />
                <ShotMarker result={shot.result} />
              </g>
            )
          }),
        )}
      </PitchDrawing>
      {shots.length === 0 ? (
        <p>{showsAll ? 'Brak strzałów.' : 'Brak strzałów w tym widoku.'}</p>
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

/** Nine parts of the pitch, divided exactly where the statistics divide them. */
function Zones({ size: { lengthMeters: length, widthMeters: width } }: { size: Match['pitch'] }) {
  /** The middle of every third, in percent. */
  const middles = [100 / 6, 50, 500 / 6]
  return (
    <g className="pitch-zones">
      {SECTOR_BORDERS.map((border) => {
        const [x, y] = [(border / 100) * length, (border / 100) * width]
        return (
          <g key={border}>
            <line x1={x} y1={0} x2={x} y2={width} />
            <line x1={0} y1={y} x2={length} y2={y} />
          </g>
        )
      })}
      {ZONES.map((zone, index) => (
        <text key={zone} x={(middles[index]! / 100) * length} y={-0.9}>
          {ZONE_LABELS[zone]}
        </text>
      ))}
      {/* Beside the pitch and behind the goal, which is 1.5 m deep. */}
      {LANES.map((lane, index) => (
        <text
          key={lane}
          transform={`translate(-2.1 ${(middles[index]! / 100) * width}) rotate(-90)`}
        >
          {LANE_LABELS[lane]}
        </text>
      ))}
    </g>
  )
}

function AssistArrow({ match, shot }: { match: Match; shot: Shot }) {
  if (shot.result !== 'goal' || shot.assist?.kind !== 'pass') return null
  const from = toMeters(shot.assist.position, match.pitch)
  return (
    <>
      <Arrow from={from} to={toMeters(shot.position, match.pitch)} markerRadius={SHOT_MARKER_RADIUS} />
      <circle className="pitch-assist" cx={from.x} cy={from.y} r={0.6} />
    </>
  )
}

/** Every result has its own shape, so the map is readable in black and white too. */
export function ShotMarker({ result }: { result: Shot['result'] }) {
  const r = SHOT_MARKER_RADIUS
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
