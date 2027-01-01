import type { MouseEvent, ReactNode } from 'react'
import { AssistPath } from './AssistPath'
import type { Match, PitchPosition } from './match'
import { getTeamName } from './matchLabels'
import { PitchDrawing, ShotLine } from './PitchDrawing'
import { toMeters, toPitchPosition } from './pitchPosition'

const MARKER_RADIUS = 1

type PitchProps = {
  match: Pick<Match, 'pitch' | 'halves' | 'teams'>
  half: 1 | 2
  /** The marked place as seen on the screen, not as saved in events. */
  position: PitchPosition | null
  /** The place of the pass before a goal, also as seen on the screen. */
  assist?: PitchPosition | null
  /** Where the ball was led from after that pass, in order. */
  carry?: PitchPosition[]
  /** Where the shot crossed the goal line, also as seen on the screen. */
  aim?: PitchPosition | null
  /** Names the places that must be marked before saving; they are shown with an asterisk. */
  requiredPlaces?: string | null
  /** Marks the pitch in red, after a try to save without a required place. */
  missing?: boolean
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
  carry = [],
  aim = null,
  requiredPlaces = null,
  missing = false,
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
        <span>
          {half}. połowa
          {requiredPlaces && (
            <>
              {' · '}
              <span className={missing ? 'required error' : 'required'}>{requiredPlaces}</span>
            </>
          )}
        </span>
        <span>← {attacksLeft}</span>
      </div>
      <PitchDrawing
        size={match.pitch}
        className={onPick ? (missing ? 'pitch-active pitch-missing' : 'pitch-active') : undefined}
        label={`${half}. połowa: ${attacksRight} w prawo, ${attacksLeft} w lewo`}
        onClick={pick}
      >
        {marker && aim && <ShotLine from={marker} to={toMeters(aim, match.pitch)} />}
        {position && assist && (
          <AssistPath
            size={match.pitch}
            from={assist}
            carry={carry}
            shot={position}
            markerRadius={MARKER_RADIUS}
          />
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
