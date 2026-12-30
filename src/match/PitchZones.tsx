import type { Match } from './match'
import { LANE_LABELS, ZONE_LABELS } from './matchLabels'
import { LANES, SECTOR_BORDERS, ZONES } from './statistics'

/** Give it to PitchDrawing, so the names of the sides fit on the left. */
export const ZONES_MARGIN = 4.5

type PitchZonesProps = { size: Match['pitch'] }

/** Nine parts of the pitch, divided exactly where the statistics divide them. */
export function PitchZones({ size: { lengthMeters: length, widthMeters: width } }: PitchZonesProps) {
  /** The middle of every third, in percent. */
  const middles = [100 / 6, 50, 500 / 6]
  return (
    <g className="pitch-zones">
      {SECTOR_BORDERS.map((border) => {
        const [x, y] = [(border / 100) * length, (border / 100) * width]
        return (
          <g key={border}>
            <line x1={x} y1={0} x2={x} y2={width} />
            <line x1={0} y1={y} x2={length} y2={y} />
          </g>
        )
      })}
      {ZONES.map((zone, index) => (
        <text key={zone} x={(middles[index]! / 100) * length} y={-0.9}>
          {ZONE_LABELS[zone]}
        </text>
      ))}
      {/* Beside the pitch and behind the goal, which is 1.5 m deep. */}
      {LANES.map((lane, index) => (
        <text
          key={lane}
          transform={`translate(-2.1 ${(middles[index]! / 100) * width}) rotate(-90)`}
        >
          {LANE_LABELS[lane]}
        </text>
      ))}
    </g>
  )
}
