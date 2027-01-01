import type { Attack, AttackStep, Match, PitchPosition, Shot } from './match'
import { getDrawnSteps, type DrawnStep } from './attackSteps'
import {
  ATTACK_STEP_LABELS,
  describeAttackShot,
  describeStepWithPlayer,
  SHOT_RESULT_LABELS,
  toOptions,
} from './matchLabels'
import { ShotLine, type Point } from './PitchDrawing'
import { toMeters } from './pitchPosition'
import { SHOT_MARKER_RADIUS, ShotMarker } from './ShotMarker'

// All sizes are in meters of the pitch.
const HEAD_LENGTH = 1.6
export const START_RADIUS = 1
const NUMBER_RADIUS = 1.1
/** From the line to the middle of its number. With the radius it still fits beside the pitch. */
const NUMBER_DISTANCE = 1.8
/** The lines are thin, so an invisible wider one reacts to the mouse and to a finger. */
const TARGET_WIDTH = 2.6
const WAVE_LENGTH = 2.4
const WAVE_HEIGHT = 1.2

/** The shot at the end of the attack, with places turned in the same way as in the attack. */
export type DrawnShot = Pick<Shot, 'result' | 'playerNumber'> & {
  position: PitchPosition
  aim: PitchPosition | null
}

/** The index of a step, or the shot at the end. */
export type AttackPart = number | 'shot'

type AttackPathProps = Pick<Attack, 'startPosition' | 'steps'> & {
  size: Match['pitch']
  shot: DrawnShot | null
  /** The part that the coach is correcting or pointing at. */
  chosenPart?: AttackPart | null
  /** Null when the mouse leaves. A tap points at a part too. */
  onPoint?: (part: AttackPart | null) => void
  /** The start of a run whose end is not marked yet. */
  runFrom?: PitchPosition | null
}

/** How the attack went, to be put on a PitchDrawing. Every kind of step has its own shape. */
export function AttackPath({
  size,
  startPosition,
  steps,
  shot,
  chosenPart = null,
  onPoint,
  runFrom = null,
}: AttackPathProps) {
  const start = startPosition && toMeters(startPosition, size)
  const shotPlace = shot && toMeters(shot.position, size)
  const center = { x: size.lengthMeters / 2, y: size.widthMeters / 2 }
  const drawn = getDrawnSteps({ startPosition, steps }).map((step) => ({
    ...step,
    from: toMeters(step.from, size),
    to: toMeters(step.to, size),
  }))
  const titles = drawn.map(({ number }, index) => describeStepWithPlayer(steps[index]!, number))
  const classOf = (index: number) =>
    index === chosenPart ? 'attack-step attack-step-chosen' : 'attack-step'

  return (
    <>
      {shot?.aim && shotPlace && <ShotLine from={shotPlace} to={toMeters(shot.aim, size)} />}
      {drawn.map(({ kind, from, to }, index) => {
        const isUnderShot = shotPlace && getDistance(to, shotPlace) < SHOT_MARKER_RADIUS
        return (
          <g
            key={index}
            className={classOf(index)}
            data-kind={kind}
            {...getPointHandlers(index, onPoint)}
          >
            <title>{titles[index]}</title>
            <StepShape
              kind={kind}
              from={from}
              to={to}
              center={center}
              // Otherwise the marker of the shot would hide the head of the arrow.
              gap={isUnderShot ? SHOT_MARKER_RADIUS : 0}
            />
          </g>
        )
      })}
      {start && <StartMarker {...start} />}
      {runFrom && <circle className="attack-run-start" {...toCircle(toMeters(runFrom, size))} r={0.6} />}
      {shot && shotPlace && (
        <g
          className={chosenPart === 'shot' ? 'attack-shot attack-shot-chosen' : 'attack-shot'}
          transform={`translate(${shotPlace.x} ${shotPlace.y})`}
          {...getPointHandlers('shot', onPoint)}
        >
          <title>{describeAttackShot(shot)}</title>
          <circle className="attack-shot-ring" r={SHOT_MARKER_RADIUS * 1.5} />
          <ShotMarker result={shot.result} />
        </g>
      )}
      {/* On top of everything, because the order matters most. */}
      {drawn.map((step, index) => {
        if (step.number === null) return null
        const { x, y } = getNumberPlace(step, center)
        return (
          <g
            key={index}
            className={`${classOf(index)} attack-number`}
            {...getPointHandlers(index, onPoint)}
          >
            <title>{titles[index]}</title>
            <circle cx={x} cy={y} r={NUMBER_RADIUS} />
            <text x={x} y={y} dy="0.35em">
              {step.number}
            </text>
          </g>
        )
      })}
    </>
  )
}

/** For everything that shows a part of the attack, so the drawing and the list work the same. */
export function getPointHandlers(part: AttackPart, onPoint?: (part: AttackPart | null) => void) {
  if (!onPoint) return {}
  return {
    onMouseEnter: () => onPoint(part),
    onMouseLeave: () => onPoint(null),
    onClick: () => onPoint(part),
  }
}

type AttackLegendProps = {
  steps: AttackStep[]
  shotResults: Shot['result'][]
}

/** Explains only the signs that are really on the drawings. */
export function AttackLegend({ steps, shotResults }: AttackLegendProps) {
  const kinds = toOptions(ATTACK_STEP_LABELS).filter(([used]) =>
    steps.some(({ kind }) => kind === used),
  )
  const results = toOptions(SHOT_RESULT_LABELS).filter(([used]) => shotResults.includes(used))
  return (
    <ul className="legend" aria-label="Legenda rysunku akcji">
      <li>
        <svg className="legend-marker" viewBox="-2 -2 4 4" aria-hidden="true">
          <StartMarker x={0} y={0} />
        </svg>
        Początek
      </li>
      {kinds.map(([kind, label]) => (
        <li key={kind}>
          <svg className="legend-marker legend-step" viewBox="0 -2 8 4" aria-hidden="true">
            <g className="attack-step">
              <StepShape
                kind={kind}
                from={kind === 'recovery' ? { x: 4, y: 0 } : { x: 0.5, y: kind === 'high-pass' ? 0.8 : 0 }}
                to={kind === 'recovery' ? { x: 4, y: 0 } : { x: 7.5, y: kind === 'high-pass' ? 0.8 : 0 }}
                center={{ x: 4, y: -5 }}
                gap={0}
              />
            </g>
          </svg>
          {label}
        </li>
      ))}
      {results.map(([result, label]) => (
        <li key={result}>
          <svg className="legend-marker" viewBox="-2 -2 4 4" aria-hidden="true">
            <ShotMarker result={result} />
          </svg>
          {result === 'own-goal' ? label : `Strzał: ${label}`}
        </li>
      ))}
    </ul>
  )
}

export function StartMarker({ x, y }: Point) {
  return (
    <>
      <circle className="pitch-marker attack-start" cx={x} cy={y} r={START_RADIUS} />
      <circle className="attack-start-dot" cx={x} cy={y} r={START_RADIUS * 0.35} />
    </>
  )
}

type StepShapeProps = Pick<DrawnStep, 'kind'> & {
  from: Point
  to: Point
  /** A high pass bends towards it, so its arc never leaves the drawing. */
  center: Point
  /** How far before its end the arrow stops. */
  gap: number
}

/** One arrow without its number. Drawn as if it pointed right, then turned, like Arrow. */
export function StepShape({ kind, from, to, center, gap }: StepShapeProps) {
  if (kind === 'recovery') {
    return (
      <>
        <path className="attack-recovery" d={`M ${to.x} ${to.y - 1.3} l 1.3 2.2 h -2.6 Z`} />
        <circle className="attack-target" {...toCircle(to)} r={TARGET_WIDTH / 2} />
      </>
    )
  }
  const length = getDistance(from, to)
  // There is no room for an arrow, but the step must not disappear.
  if (length - gap < HEAD_LENGTH * 1.25) {
    return (
      <g>
        <circle className="attack-dot" {...toCircle(to)} r={0.5} />
        <circle className="attack-target" {...toCircle(to)} r={TARGET_WIDTH / 2} />
      </g>
    )
  }

  const bend = kind === 'high-pass' ? getBend(from, to, center) : 0
  // The arc is twice lower than its control point, which also gives the direction at the end.
  const control = { x: length / 2, y: 2 * bend }
  const angle = Math.atan2(-control.y, length - control.x)
  const beforeEnd = (distance: number) => ({
    x: length - distance * Math.cos(angle),
    y: -distance * Math.sin(angle),
  })
  const tip = beforeEnd(gap)
  const neck = beforeEnd(gap + HEAD_LENGTH)
  const line =
    kind === 'dribble'
      ? getWave(neck.x)
      : kind === 'high-pass'
        ? `M 0 0 Q ${control.x} ${control.y} ${neck.x} ${neck.y}`
        : `M 0 0 H ${neck.x}`
  return (
    <g transform={`translate(${from.x} ${from.y}) rotate(${toDegrees(Math.atan2(to.y - from.y, to.x - from.x))})`}>
      <path
        className={kind === 'run' ? 'attack-line attack-run' : 'attack-line'}
        d={line}
      />
      <path
        className="attack-head"
        d={`M 0 0 L ${-HEAD_LENGTH} -0.8 L ${-HEAD_LENGTH} 0.8 Z`}
        transform={`translate(${tip.x} ${tip.y}) rotate(${toDegrees(angle)})`}
      />
      <path className="attack-target" d={`${line} L ${tip.x} ${tip.y}`} strokeWidth={TARGET_WIDTH} />
    </g>
  )
}

/** Whole waves only, so the line always ends in the middle of the arrow head. */
function getWave(length: number): string {
  const count = Math.max(1, Math.round(length / WAVE_LENGTH))
  const half = length / count / 2
  return `M 0 0 q ${half / 2} ${-WAVE_HEIGHT} ${half} 0${` t ${half} 0`.repeat(count * 2 - 1)}`
}

/** Height of the arc of a high pass; the sign says on which side of the line it is. */
function getBend(from: Point, to: Point, center: Point): number {
  const height = Math.min(5, Math.max(1, getDistance(from, to) * 0.2))
  const side =
    (to.x - from.x) * (center.y - (from.y + to.y) / 2) -
    (to.y - from.y) * (center.x - (from.x + to.x) / 2)
  return side >= 0 ? height : -height
}

type StepInMeters = Pick<DrawnStep, 'kind'> & { from: Point; to: Point }

/** Beside the middle of the line, so the number does not cover even a very short step. */
function getNumberPlace({ kind, from, to }: StepInMeters, center: Point): Point {
  const length = getDistance(from, to)
  if (length === 0) return { x: to.x, y: to.y + (to.y < center.y ? 2.4 : -2.4) }
  const bend = kind === 'high-pass' ? getBend(from, to, center) : 0
  // A pass there and back has its two numbers on both sides, because each is on its own left.
  const distance = bend === 0 ? -NUMBER_DISTANCE : bend + Math.sign(bend) * NUMBER_DISTANCE
  return {
    x: (from.x + to.x) / 2 - ((to.y - from.y) / length) * distance,
    y: (from.y + to.y) / 2 + ((to.x - from.x) / length) * distance,
  }
}

function getDistance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

function toDegrees(radians: number): number {
  return (radians * 180) / Math.PI
}

function toCircle({ x, y }: Point) {
  return { cx: x, cy: y }
}
