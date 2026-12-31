import {
  MATCH_FORMAT_VERSION,
  type Assist,
  type Attack,
  type AttackEnd,
  type AttackStep,
  type BreakReason,
  type DangerousLoss,
  type GameBreak,
  type Half,
  type Match,
  type MatchEvent,
  type Player,
  type Position,
  type SetPiece,
  type Shot,
  type Team,
  type TeamSide,
} from './match'
import {
  ATTACK_REASON_LABELS,
  ATTACK_START_LABELS,
  ATTACK_TYPE_LABELS,
  GOALKEEPER_HAND_LABELS,
  LOSS_RESULT_LABELS,
  SET_PIECE_KIND_LABELS,
  SET_PIECE_RESULT_LABELS,
  SHOT_RESULT_LABELS,
  TEAM_LABELS,
} from './matchLabels'
import {
  constant,
  date,
  flag,
  id,
  keyOf,
  list,
  nullable,
  number,
  object,
  pitchSize,
  place,
  positive,
  source,
  text,
  variant,
  video,
  type Reader,
} from './readers'

const side = keyOf<TeamSide>(TEAM_LABELS)
const playerNumber = nullable(number)

const team = object<Team>({
  name: text,
  players: list(
    object<Player>({
      number,
      position: nullable(
        keyOf<Position>({ goalkeeper: true, defender: true, midfielder: true, forward: true }),
      ),
    }),
  ),
})

const half = object<Half>({
  startSeconds: nullable(number),
  endSeconds: nullable(number),
  homeAttacks: keyOf<Half['homeAttacks']>({ left: true, right: true }),
})

function halves(value: unknown): Match['halves'] {
  const [first, second, ...others] = list(half)(value)
  if (!first || !second || others.length > 0) throw new TypeError('A match has two halves')
  return [first, second]
}

const gameBreak = object<GameBreak>({
  id,
  startSeconds: number,
  endSeconds: nullable(number),
  reason: nullable(
    variant<'kind', BreakReason>('kind', {
      timeout: object<Extract<BreakReason, { kind: 'timeout' }>>({
        kind: constant('timeout'),
        team: side,
      }),
      var: object<{ kind: 'var' }>({ kind: constant('var') }),
      other: object<{ kind: 'other' }>({ kind: constant('other') }),
    }),
  ),
})

const eventBase = {
  id,
  seconds: number,
  team: side,
  position: place,
  note: text,
  source,
  approved: flag,
  highlighted: flag,
}

const event = variant<'type', MatchEvent>('type', {
  shot: object<Shot>({
    ...eventBase,
    type: constant('shot'),
    playerNumber,
    result: keyOf(SHOT_RESULT_LABELS),
    setPieceId: nullable(id),
    assist: nullable(
      variant<'kind', Assist>('kind', {
        pass: object<Extract<Assist, { kind: 'pass' }>>({
          kind: constant('pass'),
          playerNumber,
          position: place,
        }),
        none: object<{ kind: 'none' }>({ kind: constant('none') }),
      }),
    ),
    aim: nullable(number),
    aimHeight: nullable(number),
    goalkeeperHand: nullable(keyOf(GOALKEEPER_HAND_LABELS)),
  }),
  'set-piece': object<SetPiece>({
    ...eventBase,
    type: constant('set-piece'),
    kind: keyOf(SET_PIECE_KIND_LABELS),
    result: keyOf(SET_PIECE_RESULT_LABELS),
  }),
  'dangerous-loss': object<DangerousLoss>({
    ...eventBase,
    type: constant('dangerous-loss'),
    playerNumber,
    result: keyOf(LOSS_RESULT_LABELS),
  }),
})

type BallStep = Extract<AttackStep, { kind: 'ground-pass' | 'high-pass' | 'dribble' }>
const ballStep = object<BallStep>({
  kind: keyOf<BallStep['kind']>({ 'ground-pass': true, 'high-pass': true, dribble: true }),
  to: place,
  playerNumber,
})

const step = variant<'kind', AttackStep>('kind', {
  'ground-pass': ballStep,
  'high-pass': ballStep,
  dribble: ballStep,
  recovery: object<Extract<AttackStep, { kind: 'recovery' }>>({
    kind: constant('recovery'),
    at: place,
    playerNumber,
  }),
  run: object<Extract<AttackStep, { kind: 'run' }>>({
    kind: constant('run'),
    from: place,
    to: place,
    playerNumber,
  }),
})

const attack = object<Attack>({
  id,
  startSeconds: number,
  end: nullable(
    variant<'kind', AttackEnd>('kind', {
      shot: object<Extract<AttackEnd, { kind: 'shot' }>>({ kind: constant('shot'), shotId: id }),
      'no-shot': object<Extract<AttackEnd, { kind: 'no-shot' }>>({
        kind: constant('no-shot'),
        seconds: number,
        reason: nullable(keyOf(ATTACK_REASON_LABELS)),
      }),
    }),
  ),
  team: nullable(side),
  startKind: nullable(keyOf(ATTACK_START_LABELS)),
  startPosition: nullable(place),
  attackType: nullable(keyOf(ATTACK_TYPE_LABELS)),
  steps: list(step),
  note: text,
  source,
  approved: flag,
})

/**
 * Checks a match of the current version. It checks only the shape of the data: times that do not
 * fit together can be corrected in the app, so they must not make a backup impossible to open.
 */
export const readMatch: Reader<Match> = object<Match>({
  formatVersion: constant(MATCH_FORMAT_VERSION),
  id,
  video: nullable(video),
  date,
  competition: text,
  teams: object<Match['teams']>({ home: team, away: team }),
  ownTeam: side,
  score: object<Match['score']>({ home: nullable(number), away: nullable(number) }),
  halfMinutes: positive,
  pitch: pitchSize,
  halves,
  breaks: list(gameBreak),
  events: list(event),
  attacks: list(attack),
  coachNotes: text,
})
