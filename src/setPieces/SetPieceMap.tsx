import type { MouseEvent, ReactNode } from 'react'
import { StepShape } from '../match/AttackDrawing'
import type { Match, PitchPosition, Shot } from '../match/match'
import { MARGIN, PitchLines, ShotLine, type Point } from '../match/PitchDrawing'
import { toOptions } from '../match/matchLabels'
import { getAimPosition } from '../match/shotAim'
import { ShotMarker } from '../match/ShotMarker'
import { toHalfPosition, toMapPoint } from './halfPitch'
import type { Pass, RivalSetPiece } from './rival'
import { describeMap, PASS_LABELS, RIVAL_SHOT_LABELS, ROLE_LABELS, RUN_LABEL } from './rivalLabels'
import { getPlayers, type DrawnRivalShot, type PlayerRole } from './setPieceDraft'

// In meters of the pitch.
const PLAYER_RADIUS = 1.15
const BALL_RADIUS = 0.75
/** A mark under a player is this many times bigger, so its edge is still visible. */
const COVERED_SCALE = 1.6
/** Room for a player on the halfway line. */
const BOTTOM_MARGIN = 1.5

type SetPieceMapProps = {
  setPiece: RivalSetPiece
  size: Match['pitch']
  /** Separate, because while it is being described its result may still be missing. */
  shot: DrawnRivalShot | null
  /** Ids of players marked for a correction or a run. */
  markedIds?: (string | null | undefined)[]
  /** Marks the map in red, after a try to save without a required place. */
  missing?: boolean
  onPick?: (position: PitchPosition) => void
  /** The beginning of the text read out instead of the map. */
  title?: string
}

/** The attacked half with its goal at the top, the players, passes, runs and the shot. */
export function SetPieceMap({
  setPiece,
  size,
  shot,
  markedIds = [],
  missing,
  onPick,
  title,
}: SetPieceMapProps) {
  const { ball, passes, runs, attackers } = setPiece
  const toPoint = (position: PitchPosition) => toMapPoint(position, size)
  const center = { x: size.widthMeters / 2, y: size.lengthMeters / 4 }
  const players = getPlayers(setPiece).map((player) => ({
    ...player,
    point: toPoint(player.position),
  }))
  const shotPoint = shot && toPoint(shot.position)
  const isCovered = (point: Point) =>
    players.some((player) => getDistance(player.point, point) < PLAYER_RADIUS)
  /** An arrow stops at the edge of a mark, which would hide its head. */
  const getGap = (point: Point) => {
    const isUnderShot = shotPoint && getDistance(shotPoint, point) < PLAYER_RADIUS
    if (isCovered(point)) return isUnderShot ? PLAYER_RADIUS * COVERED_SCALE : PLAYER_RADIUS
    return isUnderShot ? PLAYER_RADIUS : 0
  }

  const arrows: { kind: Pass['kind'] | 'run'; from: PitchPosition; to: PitchPosition }[] = [
    ...runs.flatMap(({ attackerId, to }) => {
      const runner = attackers.find(({ id }) => id === attackerId)
      return runner ? [{ kind: 'run' as const, from: runner.position, to }] : []
    }),
    ...(ball
      ? passes.map(({ kind, to }, index) => ({ kind, from: passes[index - 1]?.to ?? ball, to }))
      : []),
  ]

  const pick = (event: MouseEvent<SVGSVGElement>) => {
    const grass = event.currentTarget.querySelector('.pitch-grass')!
    onPick?.(toHalfPosition(event, grass.getBoundingClientRect()))
  }

  return (
    <HalfPitch
      size={size}
      label={describeMap(setPiece, shot, title)}
      missing={missing}
      onClick={onPick && pick}
    >
      {shot && shotPoint && shot.aim !== null && (
        <ShotLine from={shotPoint} to={toPoint(getAimPosition(shot.aim, size))} />
      )}
      {arrows.map(({ kind, from, to }, index) => (
        <g key={index} className="attack-step" data-kind={kind}>
          <StepShape
            kind={kind}
            from={toPoint(from)}
            to={toPoint(to)}
            center={center}
            gap={getGap(toPoint(to))}
          />
        </g>
      ))}
      {/* Below the players, or they would hide the numbers. */}
      {shot && shotPoint && (
        <Mark point={shotPoint} isCovered={isCovered(shotPoint)} className="set-piece-shot">
          <ShotSign result={shot.result} />
        </Mark>
      )}
      {ball && (
        <Mark point={toPoint(ball)} isCovered={isCovered(toPoint(ball))} className="set-piece-ball">
          <BallSign />
        </Mark>
      )}
      {players.map(({ role, id, number, point }) => (
        <g
          key={`${role}-${id}`}
          className={
            markedIds.includes(id) ? `set-piece-${role} set-piece-marked` : `set-piece-${role}`
          }
          transform={`translate(${point.x} ${point.y})`}
        >
          <PlayerSign role={role} number={number} />
        </g>
      ))}
    </HalfPitch>
  )
}

type HalfPitchProps = {
  size: Match['pitch']
  label: string
  /** Marks the map in red, after a try to save without a required place. */
  missing?: boolean
  onClick?: (event: MouseEvent<SVGSVGElement>) => void
  /** In meters from the top left corner of the map. */
  children: ReactNode
}

/** An empty attacked half with its goal at the top. */
export function HalfPitch({ size, label, missing = false, onClick, children }: HalfPitchProps) {
  const { lengthMeters, widthMeters } = size
  const width = widthMeters + 2 * MARGIN
  const height = lengthMeters / 2 + MARGIN
  return (
    <svg
      className={`pitch${onClick ? ' pitch-active' : ''}${missing ? ' pitch-missing' : ''}`}
      viewBox={`${-MARGIN} ${-MARGIN} ${width} ${height + BOTTOM_MARGIN}`}
      role="img"
      aria-label={label}
      onClick={onClick}
    >
      {/* No outline and not turned, because clicks are measured from it. */}
      <rect className="pitch-grass" width={widthMeters} height={lengthMeters / 2} />
      {/* The inner svg cuts off the other half of the same lines. */}
      <svg
        x={-MARGIN}
        y={-MARGIN}
        width={width}
        height={height + 0.125}
        viewBox={`${-MARGIN} ${-MARGIN} ${width} ${height + 0.125}`}
      >
        <g transform={`translate(0 ${lengthMeters}) rotate(-90)`}>
          <PitchLines size={size} />
        </g>
      </svg>
      {children}
    </svg>
  )
}

type MarkProps = { point: Point; isCovered: boolean; className: string; children: ReactNode }

function Mark({ point, isCovered, className, children }: MarkProps) {
  return (
    <g
      className={className}
      transform={`translate(${point.x} ${point.y}) scale(${isCovered ? COVERED_SCALE : 1})`}
    >
      {children}
    </g>
  )
}

export function BallSign() {
  return <circle className="pitch-marker" r={BALL_RADIUS} />
}

function ShotSign({ result }: { result: Shot['result'] | null }) {
  // Only until the coach chooses the result.
  return result ? <ShotMarker result={result} /> : <circle className="shot-unknown" r={1} />
}

/** Every role has its own shape, so the map is readable without colors too. */
function PlayerSign({ role, number }: { role: PlayerRole; number: number | null }) {
  const r = PLAYER_RADIUS
  switch (role) {
    case 'attacker':
      return (
        <>
          <circle r={r} />
          {number !== null && <text dy="0.35em">{number}</text>}
        </>
      )
    case 'defender':
      return <rect x={-r * 0.85} y={-r * 0.85} width={r * 1.7} height={r * 1.7} />
    case 'goalkeeper':
      return <path d={`M 0 ${-r * 1.25} L ${r * 1.25} ${r * 0.95} H ${-r * 1.25} Z`} />
  }
}

type MapLegendProps = {
  label: string
  /** What is drawn on one map or on many, each with its shot. */
  drawn: (Pick<RivalSetPiece, 'ball' | 'passes'> &
    Partial<Pick<RivalSetPiece, 'attackers' | 'defenders' | 'goalkeeper' | 'runs'>> & {
      shot: DrawnRivalShot | null
    })[]
}

/** Explains only the signs that are really on the maps. */
export function MapLegend({ label, drawn }: MapLegendProps) {
  const players = drawn.flatMap(({ attackers = [], defenders = [], goalkeeper = null }) =>
    getPlayers({ attackers, defenders, goalkeeper }),
  )
  const roles = (['attacker', 'defender', 'goalkeeper'] as const).filter((role) =>
    players.some((player) => player.role === role),
  )
  const arrows = [
    ...(['ground-pass', 'high-pass'] as const)
      .filter((kind) => drawn.some(({ passes }) => passes.some((pass) => pass.kind === kind)))
      .map((kind) => [kind, PASS_LABELS[kind]] as const),
    ...(drawn.some(({ runs = [] }) => runs.length > 0) ? [['run', RUN_LABEL] as const] : []),
  ]
  const results = toOptions(RIVAL_SHOT_LABELS).filter(([result]) =>
    drawn.some(({ shot }) => shot?.result === result),
  )
  return (
    <ul className="legend" aria-label={label}>
      {drawn.some(({ ball }) => ball) && (
        <LegendItem label="Piłka">
          <BallSign />
        </LegendItem>
      )}
      {roles.map((role) => (
        <LegendItem key={role} label={ROLE_LABELS[role]}>
          <g className={`set-piece-${role}`}>
            <PlayerSign role={role} number={null} />
          </g>
        </LegendItem>
      ))}
      {arrows.map(([kind, arrowLabel]) => (
        <li key={kind}>
          <svg className="legend-marker legend-step" viewBox="0 -2 8 4" aria-hidden="true">
            <StepShape
              kind={kind}
              from={{ x: 0.5, y: kind === 'high-pass' ? 0.8 : 0 }}
              to={{ x: 7.5, y: kind === 'high-pass' ? 0.8 : 0 }}
              center={{ x: 4, y: -5 }}
              gap={0}
            />
          </svg>
          {arrowLabel}
        </li>
      ))}
      {results.map(([result, resultLabel]) => (
        <LegendItem key={result} label={`Strzał: ${resultLabel.toLowerCase()}`}>
          <ShotSign result={result} />
        </LegendItem>
      ))}
    </ul>
  )
}

function LegendItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <li>
      <svg className="legend-marker" viewBox="-2 -2 4 4" aria-hidden="true">
        {children}
      </svg>
      {label}
    </li>
  )
}

function getDistance(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}
