import type { MouseEvent, ReactNode } from 'react'
import type { Match, PitchPosition } from './match'
import { getTeamName } from './matchLabels'
import { Arrow, PitchDrawing, ShotLine } from './PitchDrawing'
import { toMeters, toPitchPosition } from './pitchPosition'

const MARKER_RADIUS = 1

type PitchProps = {
  match: Pick<Match, 'pitch' | 'halves' | 'teams'>
  half: 1 | 2
  /** The marked place as seen on the screen, not as saved in events. */
  position: PitchPosition | null
  /** The place of the pass before a goal, also as seen on the screen. */
  assist?: PitchPosition | null
  /** Where the shot crossed the goal line, also as seen on the screen. */
  aim?: PitchPosition | null
  /** Null when there is no event to mark, so a click does nothing. */
  onPick: ((position: PitchPosition) => void) | null
  /** Anything else to draw, in meters, e.g. a key action. */
  children?: ReactNode
}

export function Pitch({
  match,
  half,
  position,
  assist = null,
  aim = null,
  onPick,
  children,
}: PitchProps) {
  const homeName = getTeamName(match, 'home')
  const awayName = getTeamName(match, 'away')
  const [attacksRight, attacksLeft] =
    match.halves[half - 1]!.homeAttacks === 'right' ? [homeName, awayName] : [awayName, homeName]
  const marker = position && toMeters(position, match.pitch)
  const assistMarker = assist && toMeters(assist, match.pitch)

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
      <PitchDrawing
        size={match.pitch}
        className={onPick ? 'pitch-active' : undefined}
        label={`${half}. połowa: ${attacksRight} w prawo, ${attacksLeft} w lewo`}
        onClick={pick}
      >
        {marker && aim && <ShotLine from={marker} to={toMeters(aim, match.pitch)} />}
        {marker && assistMarker && (
          <Arrow from={assistMarker} to={marker} markerRadius={MARKER_RADIUS} />
        )}
        {assistMarker && (
          <circle className="pitch-assist" cx={assistMarker.x} cy={assistMarker.y} r={0.8} />
        )}
        {marker && (
          <circle className="pitch-marker" cx={marker.x} cy={marker.y} r={MARKER_RADIUS} />
        )}
        {children}
      </PitchDrawing>
    </section>
  )
}
