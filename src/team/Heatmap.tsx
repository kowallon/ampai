import type { Match, PitchPosition } from '../match/match'
import { getContour, getDensity } from './density'

/** With fewer events a stain would only pretend that there is a pattern. */
export const MIN_HEATMAP_EVENTS = 5

/** Steps from light to dark. Each layer lies on the previous ones, so they add up. */
const LAYERS = Array.from({ length: 14 }, (_, index) => index + 1)

type HeatmapProps = {
  places: PitchPosition[]
  size: Match['pitch']
}

/** To be put on the grass, under the lines. The darkest place always has the most events. */
export function Heatmap({ places, size }: HeatmapProps) {
  const density = getDensity(places, size)
  return (
    <g className="heatmap">
      {LAYERS.map((layer) => (
        <path key={layer} d={getContour(density, (layer / (LAYERS.length + 1)) * density.max)} />
      ))}
    </g>
  )
}

export function HeatmapLegend() {
  return (
    <p className="heatmap-legend">
      mniej
      <svg viewBox={`0 0 ${LAYERS.length + 1} 1`} preserveAspectRatio="none" aria-hidden="true">
        <rect className="pitch-grass" width={LAYERS.length + 1} height={1} />
        <g className="heatmap">
          {LAYERS.map((layer) => (
            <rect key={layer} x={layer} width={LAYERS.length + 1 - layer} height={1} />
          ))}
        </g>
      </svg>
      więcej
    </p>
  )
}
