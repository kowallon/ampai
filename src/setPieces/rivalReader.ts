import { SHOT_RESULT_LABELS } from '../match/matchLabels'
import {
  constant,
  date,
  flag,
  id,
  keyOf,
  list,
  matching,
  nullable,
  number,
  object,
  pitchSize,
  place,
  source,
  text,
  variant,
  video,
  type Reader,
} from '../match/readers'
import {
  RIVAL_FORMAT_VERSION,
  type Attacker,
  type Defender,
  type Ending,
  type Pass,
  type Rival,
  type RivalMatch,
  type RivalSetPiece,
  type RivalShot,
  type Run,
} from './rival'
import { KIND_LABELS, PASS_LABELS, POST_LABELS, SWING_LABELS } from './rivalLabels'

const match = object<RivalMatch>({ id, video: nullable(video), date, opponent: text, pitch: pitchSize })

const ending = variant<'kind', Ending>('kind', {
  shot: object<Extract<Ending, { kind: 'shot' }>>({
    kind: constant('shot'),
    // Fields that are not listed are left out, so nothing about the goalkeeper can get in here.
    shot: object<RivalShot>({
      position: place,
      playerNumber: nullable(number),
      result: keyOf(SHOT_RESULT_LABELS),
      aim: nullable(number),
      aimHeight: nullable(number),
    }),
  }),
  kept: object<Extract<Ending, { kind: 'kept' }>>({ kind: constant('kept') }),
  lost: object<Extract<Ending, { kind: 'lost' }>>({ kind: constant('lost') }),
})

const setPiece = object<RivalSetPiece>({
  id,
  matchId: id,
  seconds: nullable(number),
  kind: nullable(keyOf(KIND_LABELS)),
  ball: nullable(place),
  swing: nullable(keyOf(SWING_LABELS)),
  post: nullable(keyOf(POST_LABELS)),
  attackers: list(object<Attacker>({ id, position: place, number: nullable(number) })),
  defenders: list(object<Defender>({ id, position: place })),
  goalkeeper: nullable(place),
  passes: list(object<Pass>({ kind: keyOf(PASS_LABELS), to: place })),
  runs: list(object<Run>({ attackerId: id, to: place })),
  ending: nullable(ending),
  note: text,
  source,
  approved: flag,
})

/** Checks a rival of the current version, or throws when something is missing or wrong. */
export const readRival: Reader<Rival> = object<Rival>({
  formatVersion: constant(RIVAL_FORMAT_VERSION),
  id,
  // Without a name there would be nothing to click on the main page.
  name: matching(/\S/),
  matches: list(match),
  setPieces: list(setPiece),
  notes: text,
})
