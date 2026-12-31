import {
  createRival,
  createRivalMatch,
  createSetPiece,
  type Rival,
  type RivalMatch,
  type RivalSetPiece,
} from './rival'

/** Made-up data for tests. */
export function sampleRivalMatch(
  id: string,
  date: string,
  changes: Partial<RivalMatch> = {},
): RivalMatch {
  return { ...createRivalMatch(id, date), ...changes }
}

/** A set piece with every field filled in. */
export function fullSetPiece(id: string, matchId: string, seconds: number): RivalSetPiece {
  return {
    ...createSetPiece(id, matchId, seconds),
    kind: 'corner',
    ball: { x: 100, y: 0 },
    swing: 'in',
    post: 'near',
    attackers: [
      { id: 'a1', position: { x: 90, y: 40 }, number: 7 },
      { id: 'a2', position: { x: 85, y: 60 }, number: null },
    ],
    defenders: [{ id: 'd1', position: { x: 95, y: 45 } }],
    goalkeeper: { x: 99, y: 50 },
    passes: [
      { kind: 'ground-pass', to: { x: 92, y: 10 } },
      { kind: 'high-pass', to: { x: 93, y: 42 } },
    ],
    runs: [
      { attackerId: 'a1', to: { x: 93, y: 42 } },
      { attackerId: 'a2', to: { x: 92, y: 55 } },
    ],
    ending: {
      kind: 'shot',
      shot: { position: { x: 93, y: 42 }, playerNumber: 7, result: 'goal', aim: 20, aimHeight: 30 },
    },
    note: 'Krótko rozegrany',
  }
}

/** Two matches: the newer one has two set pieces, the older one has one. */
export function sampleRival(id = 'rywal-1', name = 'Żółci'): Rival {
  return {
    ...createRival(id, name),
    matches: [
      sampleRivalMatch('stary', '2026-10-01', {
        opponent: 'Czerwoni',
        video: { videoId: 'film_stary1', startSeconds: 0 },
      }),
      sampleRivalMatch('nowy', '2026-11-01', {
        opponent: 'Niebiescy',
        video: { videoId: 'film_nowy_1', startSeconds: 60 },
      }),
    ],
    setPieces: [
      fullSetPiece('s1', 'nowy', 900),
      createSetPiece('s2', 'stary', 1001),
      createSetPiece('s3', 'nowy', 300),
    ],
    notes: 'Szuka krótkiego słupka',
  }
}
