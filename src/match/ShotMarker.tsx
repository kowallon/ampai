import type { Shot } from './match'

/** In meters of the pitch. */
export const SHOT_MARKER_RADIUS = 1.1

/** Every result has its own shape, so the map is readable in black and white too. */
export function ShotMarker({ result }: { result: Shot['result'] }) {
  const r = SHOT_MARKER_RADIUS
  const className = `shot-${result}`
  switch (result) {
    case 'goal':
      return <circle className={className} r={r} />
    case 'own-goal':
      return <path className={className} d={`M 0 ${-r * 1.3} L ${r * 1.3} 0 L 0 ${r * 1.3} L ${-r * 1.3} 0 Z`} />
    case 'saved':
      return <circle className={className} r={r * 0.85} />
    case 'blocked':
      return <rect className={className} x={-r * 0.8} y={-r * 0.8} width={r * 1.6} height={r * 1.6} />
    case 'missed':
      return <path className={className} d={`M ${-r * 0.8} ${-r * 0.8} L ${r * 0.8} ${r * 0.8} M ${-r * 0.8} ${r * 0.8} L ${r * 0.8} ${-r * 0.8}`} />
  }
}
