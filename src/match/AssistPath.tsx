import { StepShape } from './AttackDrawing'
import type { Match, PitchPosition } from './match'
import { Arrow } from './PitchDrawing'
import { toMeters } from './pitchPosition'

type AssistPathProps = {
  size: Match['pitch']
  /** Where the pass came from. */
  from: PitchPosition
  /** Where the ball was led from after the pass; empty when the shot came straight from it. */
  carry: PitchPosition[]
  shot: PitchPosition
  /** Of the mark of the shot, which would hide the head of the last arrow. */
  markerRadius: number
}

/** The way of the ball from the assist to the goal: the pass, and then the dribble if there was one. */
export function AssistPath({ size, from, carry, shot, markerRadius }: AssistPathProps) {
  const start = toMeters(from, size)
  const places = [...carry, shot].map((place) => toMeters(place, size))
  const last = places.length - 1

  return (
    <>
      <Arrow from={start} to={places[0]!} markerRadius={last === 0 ? markerRadius : 0} />
      {places.slice(1).map((place, index) => (
        <g key={index} className="attack-step" data-kind="dribble">
          <StepShape
            kind="dribble"
            from={places[index]!}
            to={place}
            // Only the arc of a high pass needs it.
            center={place}
            gap={index + 1 === last ? markerRadius : 0}
          />
        </g>
      ))}
    </>
  )
}
