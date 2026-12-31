import type { MouseEventHandler, ReactNode } from 'react'
import type { Match } from './match'
import { GOAL_WIDTH } from './shotAim'

// Markings from the WAFF laws, in meters. They are the same on every pitch, unlike its size.
const GOAL_AREA_WIDTH = 10
const GOAL_AREA_DEPTH = 8
const PENALTY_MARK_DISTANCE = 8
const CENTRE_CIRCLE_RADIUS = 6
const CORNER_ARC_RADIUS = 1.5

/** Drawn only, the laws do not define it. */
const GOAL_DEPTH = 1.5
/** Space around the pitch for the goals and for clicks just outside the lines. */
export const MARGIN = 3
const ARROW_HEAD_LENGTH = 1.6

type PitchDrawingProps = {
  size: Match['pitch']
  /** Read out instead of the drawing. */
  label: string
  className?: string
  /** Space on the left, in meters, when something is written there. */
  leftMargin?: number
  onClick?: MouseEventHandler<SVGSVGElement>
  /** Drawn on the grass, under the lines, so they always stay visible. */
  background?: ReactNode
  /** Markers, in meters from the top left corner. */
  children: ReactNode
}

/** An empty pitch with its lines, the same for recording events and for the report. */
export function PitchDrawing({
  size,
  label,
  className,
  leftMargin = MARGIN,
  onClick,
  background,
  children,
}: PitchDrawingProps) {
  const { lengthMeters: length, widthMeters: width } = size

  return (
    // One unit of the viewBox is one meter; the browser scales the whole drawing.
    <svg
      className={className ? `pitch ${className}` : 'pitch'}
      viewBox={`${-leftMargin} ${-MARGIN} ${leftMargin + length + MARGIN} ${width + 2 * MARGIN}`}
      role="img"
      aria-label={label}
      onClick={onClick}
    >
      {/* No outline here, because it would make the measured rectangle bigger than the pitch. */}
      <rect className="pitch-grass" width={length} height={width} />
      {background}
      <PitchLines size={size} />
      {children}
    </svg>
  )
}

/** All lines of the pitch, in meters from the top left corner. */
export function PitchLines({ size }: { size: Match['pitch'] }) {
  const { lengthMeters: length, widthMeters: width } = size
  return (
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
  )
}

export type Point = { x: number; y: number }

/** Drawn as if it pointed right, then turned. It ends at the edge of the marker of the shot. */
export function Arrow({ from, to, markerRadius }: { from: Point; to: Point; markerRadius: number }) {
  const [dx, dy] = [to.x - from.x, to.y - from.y]
  const tip = Math.hypot(dx, dy) - markerRadius
  const neck = tip - ARROW_HEAD_LENGTH
  // The two markers are so close that there is no room for an arrow between them.
  if (neck <= 0) return null
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI
  return (
    <g className="pitch-arrow" transform={`translate(${from.x} ${from.y}) rotate(${angle})`}>
      <line x2={neck} />
      <path d={`M ${tip} 0 L ${neck} -0.8 L ${neck} 0.8 Z`} />
    </g>
  )
}

/** From the shot to the goal line. Dashed and without a head, so it is not mistaken for an assist. */
export function ShotLine({ from, to }: { from: Point; to: Point }) {
  return <line className="pitch-shot-line" x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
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
