import type { ReactNode } from 'react'
import { AttackPath, START_RADIUS, StartMarker } from '../match/AttackDrawing'
import { findShotOfAttack } from '../match/attacks'
import type { Match } from '../match/match'
import { describeAttackDetails } from '../match/matchLabels'
import { PitchDrawing } from '../match/PitchDrawing'
import { toMeters } from '../match/pitchPosition'
import { PitchZones, ZONES_MARGIN } from '../match/PitchZones'
import { getAimPosition } from '../match/shotAim'
import type { TeamAttack } from './teamData'
import { describeMoment } from './teamLabels'

type AttackStartMapProps = {
  title: string
  size: Match['pitch']
  /** Complete attacks, so each has its start. */
  attacks: TeamAttack[]
  /** The attack whose whole way is drawn. */
  shown: TeamAttack | undefined
  onShow: (item: TeamAttack) => void
  /** Drawn under everything, with its description for a screen reader. */
  background: { drawing: ReactNode; description: string } | null
}

/** Where the attacks started. All ways at once would not be readable, so only one is drawn. */
export function AttackStartMap({
  title,
  size,
  attacks,
  shown,
  onShow,
  background,
}: AttackStartMapProps) {
  const starts = attacks.flatMap((item) =>
    item.attack.startPosition ? [{ item, place: toMeters(item.attack.startPosition, size) }] : [],
  )
  return (
    <figure className="shot-map">
      <figcaption>{title} →</figcaption>
      <PitchDrawing
        size={size}
        leftMargin={ZONES_MARGIN}
        className="pitch-attack"
        label={`Mapa początków akcji, ${title}: ${attacks.length}${background ? `. ${background.description}` : ''}`}
        background={background?.drawing}
      >
        <PitchZones size={size} />
        <g className={shown && 'attack-starts-behind'}>
          {starts.map(({ item, place }) => (
            <StartMarker key={item.key} {...place} />
          ))}
        </g>
        {shown && <ShownPath item={shown} size={size} />}
        {/* On top of everything, so the drawn way never blocks another start. */}
        {starts.map(({ item, place }) => (
          <circle
            key={item.key}
            className="shot shot-target"
            cx={place.x}
            cy={place.y}
            r={START_RADIUS * 1.6}
            onClick={() => onShow(item)}
          >
            <title>
              {`${describeMoment(item.match, item.attack.startSeconds)} · ${describeAttackDetails(item.match, item.attack)}`}
            </title>
          </circle>
        ))}
      </PitchDrawing>
    </figure>
  )
}

function ShownPath({ item: { match, attack }, size }: { item: TeamAttack; size: Match['pitch'] }) {
  const shot = findShotOfAttack(match.events, attack)
  return (
    <AttackPath
      size={size}
      startPosition={attack.startPosition}
      steps={attack.steps}
      shot={
        shot && {
          position: shot.position,
          // The goal has the same width on every pitch, so its place depends on the drawn one.
          aim: shot.aim === null ? null : getAimPosition(shot.aim, size),
          result: shot.result,
          playerNumber: shot.playerNumber,
        }
      }
    />
  )
}
