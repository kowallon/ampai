import {
  createRival,
  createRivalMatch,
  createSetPiece,
  type Ending,
  type Pass,
  type Rival,
  type RivalMatch,
  type RivalSetPiece,
  type RivalShot,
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

/** Three matches with eight set pieces, few enough to be counted by hand. */
export function samplePatternRival(): Rival {
  const setPiece = (id: string, matchId: string, seconds: number | null, changes: Partial<RivalSetPiece>) => ({
    ...createSetPiece(id, matchId, seconds),
    ...changes,
  })
  const shot = (result: RivalShot['result'], playerNumber: number | null): Ending => ({
    kind: 'shot',
    shot: { position: { x: 92, y: 45 }, playerNumber, result, aim: null, aimHeight: null },
  })
  const left = { x: 100, y: 0 }
  const right = { x: 100, y: 100 }
  const pass: Pass[] = [{ kind: 'high-pass', to: { x: 92, y: 45 } }]
  return {
    ...createRival('schemat', 'Żółci'),
    matches: [
      sampleRivalMatch('m1', '2026-12-01', {
        opponent: 'Niebiescy',
        video: { videoId: 'film_mecz_1', startSeconds: 0 },
      }),
      sampleRivalMatch('m2', '2026-11-01', {
        opponent: 'Czerwoni',
        video: { videoId: 'film_mecz_2', startSeconds: 0 },
      }),
      sampleRivalMatch('m3', '2026-10-01', { opponent: 'Zieloni' }),
    ],
    setPieces: [
      setPiece('p1', 'm1', 100, { kind: 'corner', ball: left, swing: 'in', post: 'near', passes: pass, ending: shot('goal', 7) }),
      setPiece('p2', 'm1', 200, { kind: 'corner', ball: right, swing: 'out', post: 'far', passes: pass, ending: shot('saved', 7) }),
      setPiece('p3', 'm1', 300, { kind: 'free-kick', ball: { x: 80, y: 50 }, ending: shot('goal', 9) }),
      setPiece('p4', 'm2', 100, { kind: 'corner', ball: left, swing: 'in', post: 'near', passes: pass, ending: shot('own-goal', null) }),
      setPiece('p5', 'm2', 200, { kind: 'kick-in', ball: { x: 70, y: 0 }, ending: { kind: 'kept' } }),
      setPiece('p6', 'm3', null, { kind: 'corner', ball: left, post: 'near', ending: { kind: 'lost' } }),
      setPiece('p7', 'm3', 50, {}),
      setPiece('p8', 'm3', 60, { kind: 'free-kick', ball: { x: 75, y: 90 }, post: 'far', ending: shot('missed', null) }),
    ],
  }
}
