import { StepShape } from '../match/AttackDrawing'
import type { Match, PitchPosition } from '../match/match'
import { RESULTS } from '../match/ShotMap'
import { SHOT_MARKER_RADIUS, ShotMarker } from '../match/ShotMarker'
import { toMapPoint } from './halfPitch'
import type { RivalSetPiece } from './rival'
import { describeCommonMap } from './rivalLabels'
import { getDrawnSavedShot } from './setPieceDraft'
import { BallSign, HalfPitch, MapLegend } from './SetPieceMap'

type CommonMapProps = {
  setPieces: RivalSetPiece[]
  size: Match['pitch']
  describe: (setPiece: RivalSetPiece) => string
  onShow: (setPiece: RivalSetPiece) => void
}

/** Balls, first passes and shots of many set pieces. Players would make it unreadable. */
export function CommonMap({ setPieces, size, describe, onShow }: CommonMapProps) {
  const toPoint = (position: PitchPosition) => toMapPoint(position, size)
  const center = { x: size.widthMeters / 2, y: size.lengthMeters / 4 }
  const drawn = setPieces.map((setPiece) => ({
    setPiece,
    ball: setPiece.ball,
    passes: setPiece.passes.slice(0, 1),
    shot: getDrawnSavedShot(setPiece),
  }))
  const passes = drawn.flatMap(({ setPiece, ball, passes: [first], shot }) =>
    ball && first ? [{ setPiece, ball, first, shot }] : [],
  )
  const shots = drawn
    .flatMap(({ setPiece, shot }) =>
      shot?.result ? [{ setPiece, position: shot.position, result: shot.result }] : [],
    )
    .sort((a, b) => RESULTS.indexOf(a.result) - RESULTS.indexOf(b.result))

  return (
    <figure className="shot-map">
      <figcaption>Wspólna mapa</figcaption>
      <p className="hint">
        Miejsca piłki, pierwsze podania i strzały. Kliknij podanie albo strzał, aby zobaczyć cały
        fragment i film.
      </p>
      <HalfPitch size={size} label={describeCommonMap(setPieces)}>
        {passes.map(({ setPiece, ball, first, shot }) => (
          <g
            key={setPiece.id}
            className="shot attack-step"
            data-kind={first.kind}
            onClick={() => onShow(setPiece)}
          >
            <title>{describe(setPiece)}</title>
            <StepShape
              kind={first.kind}
              from={toPoint(ball)}
              to={toPoint(first.to)}
              center={center}
              gap={shot && isSamePlace(shot.position, first.to) ? SHOT_MARKER_RADIUS : 0}
            />
          </g>
        ))}
        {drawn.map(({ setPiece, ball }) => {
          if (!ball) return null
          const { x, y } = toPoint(ball)
          return (
            // Not to be clicked: balls of all corners from one side are in the same place.
            <g key={setPiece.id} className="set-piece-ball" transform={`translate(${x} ${y})`}>
              <BallSign />
            </g>
          )
        })}
        {shots.map(({ setPiece, position, result }) => {
          const { x, y } = toPoint(position)
          return (
            <g
              key={setPiece.id}
              className="shot"
              transform={`translate(${x} ${y})`}
              onClick={() => onShow(setPiece)}
            >
              <title>{describe(setPiece)}</title>
              <circle className="shot-target" r={SHOT_MARKER_RADIUS * 1.6} />
              <ShotMarker result={result} />
            </g>
          )
        })}
      </HalfPitch>
      <MapLegend label="Legenda wspólnej mapy" drawn={drawn} />
    </figure>
  )
}

function isSamePlace(a: PitchPosition, b: PitchPosition): boolean {
  return a.x === b.x && a.y === b.y
}
