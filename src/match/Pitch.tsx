import type { MouseEvent } from 'react'
import type { Match, PitchPosition } from './match'
import { TEAM_LABELS } from './matchLabels'
import { toMeters, toPitchPosition } from './pitchPosition'

// Markings from the WAFF laws, in meters. They are the same on every pitch, unlike its size.
const GOAL_WIDTH = 5
const GOAL_AREA_WIDTH = 10
const GOAL_AREA_DEPTH = 8
const PENALTY_MARK_DISTANCE = 8
const CENTRE_CIRCLE_RADIUS = 6
const CORNER_ARC_RADIUS = 1.5

/** Drawn only, the laws do not define it. */
const GOAL_DEPTH = 1.5
/** Space around the pitch for the goals and for clicks just outside the lines. */
const MARGIN = 3

type PitchProps = {
  match: Pick<Match, 'pitch' | 'halves' | 'teams'>
  half: 1 | 2
  /** The marked place as seen on the screen, not as saved in events. */
  position: PitchPosition | null
  /** Null when there is no event to mark, so a click does nothing. */
  onPick: ((position: PitchPosition) => void) | null
}

export function Pitch({ match, half, position, onPick }: PitchProps) {
  const { lengthMeters: length, widthMeters: width } = match.pitch
  const homeName = match.teams.home.name || TEAM_LABELS.home
  const awayName = match.teams.away.name || TEAM_LABELS.away
  const [attacksRight, attacksLeft] =
    match.halves[half - 1]!.homeAttacks === 'right' ? [homeName, awayName] : [awayName, homeName]
  const marker = position && toMeters(position, match.pitch)

  const pick = (event: MouseEvent<SVGSVGElement>) => {
    if (!onPick) return
    // The grass is exactly the pitch, so its place on the screen works at any size of the drawing.
    const grass = event.currentTarget.querySelector('.pitch-grass')!
    onPick(toPitchPosition(event, grass.getBoundingClientRect()))
  }

  return (
    <section aria-label="Boisko">
      <div className="pitch-directions" aria-hidden="true">
        <span>{attacksRight} →</span>
        <span>{half}. połowa</span>
        <span>← {attacksLeft}</span>
      </div>
      {/* One unit of the viewBox is one meter; the browser scales the whole drawing. */}
      <svg
        className={onPick ? 'pitch pitch-active' : 'pitch'}
        viewBox={`${-MARGIN} ${-MARGIN} ${length + 2 * MARGIN} ${width + 2 * MARGIN}`}
        role="img"
        aria-label={`${half}. połowa: ${attacksRight} w prawo, ${attacksLeft} w lewo`}
        onClick={pick}
      >
        {/* No outline here, because it would make the measured rectangle bigger than the pitch. */}
        <rect className="pitch-grass" width={length} height={width} />
        <g className="pitch-lines">
          <rect width={length} height={width} />
          <line x1={length / 2} y1={0} x2={length / 2} y2={width} />
          <circle cx={length / 2} cy={width / 2} r={CENTRE_CIRCLE_RADIUS} />
          <circle className="pitch-spot" cx={length / 2} cy={width / 2} r={0.4} />
          <LeftEnd width={width} />
          <g transform={`rotate(180 ${length / 2} ${width / 2})`}>
            <LeftEnd width={width} />
          </g>
        </g>
        {marker && <circle className="pitch-marker" cx={marker.x} cy={marker.y} r={1} />}
      </svg>
    </section>
  )
}

/** The goal, goal area, penalty mark and corners of the left end. The right end is the same, turned. */
function LeftEnd({ width }: { width: number }) {
  const middle = width / 2
  const arc = CORNER_ARC_RADIUS
  return (
    <>
      <rect x={-GOAL_DEPTH} y={middle - GOAL_WIDTH / 2} width={GOAL_DEPTH} height={GOAL_WIDTH} />
      <rect y={middle - GOAL_AREA_WIDTH / 2} width={GOAL_AREA_DEPTH} height={GOAL_AREA_WIDTH} />
      <circle className="pitch-spot" cx={PENALTY_MARK_DISTANCE} cy={middle} r={0.4} />
      <path d={`M 0 ${arc} A ${arc} ${arc} 0 0 0 ${arc} 0`} />
      <path d={`M 0 ${width - arc} A ${arc} ${arc} 0 0 1 ${arc} ${width}`} />
    </>
  )
}
