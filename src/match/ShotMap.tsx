import type { ReactNode } from 'react'
import { AssistPath } from './AssistPath'
import { StepShape } from './AttackDrawing'
import type { Match, PitchPosition, Shot } from './match'
import { ATTACK_STEP_LABELS, SHOT_RESULT_LABELS } from './matchLabels'
import { PitchDrawing, ShotLine } from './PitchDrawing'
import { toMeters } from './pitchPosition'
import { PitchZones, ZONES_MARGIN } from './PitchZones'
import { getAimPosition } from './shotAim'
import { SHOT_MARKER_RADIUS, ShotMarker } from './ShotMarker'

/** From the least to the most important, so goals are drawn on top. */
export const RESULTS: Shot['result'][] = ['missed', 'blocked', 'saved', 'own-goal', 'goal']

/** A shot from any match, ready to be drawn. */
export type MapShot = {
  /** Different for every shot on the map, also when they come from many matches. */
  key: string
  shot: Shot
  /** Where the ball was led from after the assist; empty when there was no dribble. */
  carry: PitchPosition[]
  /** Shown after pointing at the shot. */
  title: string
}

type ShotMapProps<Item extends MapShot> = {
  /** The team that takes the shots. */
  team: string
  size: Match['pitch']
  /** Shots of this team that fit the chosen view, in the order of the recording. */
  shots: Item[]
  /** False when the team has shots, but the view may hide them. */
  showsAll: boolean
  onShow: (item: Item) => void
  /** Drawn under everything, e.g. a heatmap. Its description is added to the one of the map. */
  background?: { drawing: ReactNode; description: string } | null
  /** The only shot with its lines, marked among the others. Without it all shots have lines. */
  chosenKey?: string | null
}

/**
 * Shots of one team. Places are drawn exactly as saved, with the team attacking right,
 * so changing ends at half-time does not split the map in two.
 */
export function ShotMap<Item extends MapShot>({
  team,
  size,
  shots,
  showsAll,
  onShow,
  background = null,
  chosenKey,
}: ShotMapProps<Item>) {
  const withLines =
    chosenKey === undefined ? shots : shots.filter(({ key }) => key === chosenKey)
  const groups = RESULTS.map((result) => ({
    result,
    shots: shots.filter(({ shot }) => shot.result === result),
  })).filter((group) => group.shots.length > 0)
  const hasCarry = withLines.some(({ carry }) => carry.length > 0)
  const summary = groups
    .toReversed()
    .map((group) => `${SHOT_RESULT_LABELS[group.result]}: ${group.shots.length}`)
    .join(', ')

  return (
    <figure className="shot-map">
      <figcaption>{team} →</figcaption>
      <PitchDrawing
        size={size}
        leftMargin={ZONES_MARGIN}
        label={`Mapa strzałów, ${team}: ${summary || 'brak strzałów'}${background ? `. ${background.description}` : ''}`}
        background={background?.drawing}
      >
        <PitchZones size={size} />
        {withLines.map(
          ({ key, shot }) =>
            shot.aim !== null && (
              <ShotLine
                key={key}
                from={toMeters(shot.position, size)}
                to={toMeters(getAimPosition(shot.aim, size), size)}
              />
            ),
        )}
        {/* Arrows are below all markers, so they never hide a shot. */}
        {withLines.map(({ key, shot, carry }) => (
          <Assist key={key} size={size} shot={shot} carry={carry} />
        ))}
        {groups.flatMap((group) =>
          group.shots.map((item) => {
            const { key, shot, title } = item
            const { x, y } = toMeters(shot.position, size)
            return (
              <g
                key={key}
                className="shot"
                transform={`translate(${x} ${y})`}
                onClick={() => onShow(item)}
              >
                <title>{title}</title>
                {/* Easier to hit than the marker itself, especially with a finger. */}
                <circle className="shot-target" r={SHOT_MARKER_RADIUS * 1.6} />
                {key === chosenKey && (
                  <circle className="shot-chosen-ring" r={SHOT_MARKER_RADIUS * 1.7} />
                )}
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
          {hasCarry && (
            <li>
              <svg className="legend-marker legend-step" viewBox="0 -2 8 4" aria-hidden="true">
                <StepShape
                  kind="dribble"
                  from={{ x: 0.5, y: 0 }}
                  to={{ x: 7.5, y: 0 }}
                  center={{ x: 4, y: 0 }}
                  gap={0}
                />
              </svg>
              {ATTACK_STEP_LABELS.dribble}
            </li>
          )}
        </ul>
      )}
    </figure>
  )
}

type AssistProps = Pick<MapShot, 'shot' | 'carry'> & { size: Match['pitch'] }

function Assist({ size, shot, carry }: AssistProps) {
  if (shot.result !== 'goal' || shot.assist?.kind !== 'pass') return null
  const from = toMeters(shot.assist.position, size)
  return (
    <>
      <AssistPath
        size={size}
        from={shot.assist.position}
        carry={carry}
        shot={shot.position}
        markerRadius={SHOT_MARKER_RADIUS}
      />
      <circle className="pitch-assist" cx={from.x} cy={from.y} r={0.6} />
    </>
  )
}
