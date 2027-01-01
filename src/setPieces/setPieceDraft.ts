import type { Match, PitchPosition } from '../match/match'
import { parseOptionalTime, type Parsed } from '../match/matchFields'
import { canHaveAim, fitAim } from '../match/shotAim'
import { formatTime } from '../player/time'
import { getMeters } from './halfPitch'
import {
  createSetPiece,
  removeAttacker,
  type Ending,
  type Pass,
  type RivalSetPiece,
  type RivalShot,
} from './rival'

/** Seven players are in a team, and the goalkeeper of the attacking one stays in the own area. */
export const MAX_FIELD_PLAYERS = 6
/**
 * A click so close to the middle of a player means this player, in meters. It is a bit less than
 * the drawn sign, so players of a wall can be added side by side.
 */
const HIT_RADIUS = 1

/** What the next click on the map does. */
export type Tool = 'ball' | 'attacker' | 'defender' | 'goalkeeper' | Pass['kind'] | 'run' | 'shot'

export type PlayerRole = 'attacker' | 'defender' | 'goalkeeper'
export type PlacedPlayer = {
  role: PlayerRole
  /** There is only one goalkeeper, so the role is also the id. */
  id: string
  position: PitchPosition
  number: number | null
}
type PlayerRef = Pick<PlacedPlayer, 'role' | 'id'>

/** An arrow, to know which one was drawn last. The attacker has at most one run. */
type ArrowRef = { kind: 'pass' } | { kind: 'run'; attackerId: string }

/** A shot whose place or result may still be missing. */
type ShotDraft = Omit<RivalShot, 'position' | 'playerNumber' | 'result'> & {
  position: PitchPosition | null
  numberText: string
  result: RivalShot['result'] | null
}

/** The set piece being described. */
export type SetPieceDraft = {
  isNew: boolean
  /** Its time and ending are filled in only by finishDraft, from the fields below. */
  setPiece: RivalSetPiece
  timeText: string
  endingKind: Ending['kind'] | null
  /** Kept also after choosing another ending, so a wrong click loses nothing. */
  shot: ShotDraft
  tool: Tool
  chosen: PlayerRef | null
  /** What was typed as the number of the chosen attacker, also when it is not correct. */
  numberText: string
  /** The next click moves the chosen player. */
  isMoving: boolean
  /** The attacker whose run has no end yet. */
  runnerId: string | null
  /** From the oldest. */
  arrows: ArrowRef[]
  /** Why the last click did nothing. */
  problem: string | null
}

export function startDraft(id: string, matchId: string, seconds: number | null): SetPieceDraft {
  return { ...editSetPiece(createSetPiece(id, matchId, seconds)), isNew: true }
}

export function editSetPiece(setPiece: RivalSetPiece): SetPieceDraft {
  const { seconds, ending, passes, runs, ball } = setPiece
  const shot = ending?.kind === 'shot' ? ending.shot : null
  return {
    isNew: false,
    setPiece,
    timeText: seconds === null ? '' : formatTime(seconds),
    endingKind: ending?.kind ?? null,
    shot: {
      position: shot?.position ?? null,
      numberText: toNumberText(shot?.playerNumber ?? null),
      result: shot?.result ?? null,
      aim: shot?.aim ?? null,
      aimHeight: shot?.aimHeight ?? null,
    },
    tool: ball ? 'attacker' : 'ball',
    chosen: null,
    numberText: '',
    isMoving: false,
    runnerId: null,
    arrows: [
      ...passes.map(() => ({ kind: 'pass' }) as const),
      ...runs.map(({ attackerId }) => ({ kind: 'run', attackerId }) as const),
    ],
    problem: null,
  }
}

export function getPlayers({
  attackers,
  defenders,
  goalkeeper,
}: Pick<RivalSetPiece, 'attackers' | 'defenders' | 'goalkeeper'>): PlacedPlayer[] {
  return [
    ...defenders.map((defender) => ({ ...defender, role: 'defender' as const, number: null })),
    ...(goalkeeper
      ? [{ role: 'goalkeeper' as const, id: 'goalkeeper', position: goalkeeper, number: null }]
      : []),
    ...attackers.map((attacker) => ({ ...attacker, role: 'attacker' as const })),
  ]
}

export function getChosenPlayer({ setPiece, chosen }: SetPieceDraft): PlacedPlayer | null {
  return (chosen && getPlayers(setPiece).find((player) => isSame(player, chosen))) ?? null
}

export function setTool(draft: SetPieceDraft, tool: Tool): SetPieceDraft {
  return { ...release(draft), tool }
}

/** The second click on the same answer takes it back. */
export function setEnding(draft: SetPieceDraft, kind: Ending['kind']): SetPieceDraft {
  const endingKind = kind === draft.endingKind ? null : kind
  if (endingKind === 'shot') return { ...setTool(draft, 'shot'), endingKind }
  return { ...(draft.tool === 'shot' ? setTool(draft, 'attacker') : draft), endingKind }
}

export function changeShot(draft: SetPieceDraft, changes: Partial<ShotDraft>): SetPieceDraft {
  return { ...draft, shot: { ...draft.shot, ...changes } }
}

/** The new id is used only when the click adds a player. */
export function clickMap(
  draft: SetPieceDraft,
  place: PitchPosition,
  size: Match['pitch'],
  newId: string,
): SetPieceDraft {
  const { setPiece, tool, chosen } = draft
  if (draft.isMoving && chosen) {
    return { ...draft, setPiece: movePlayer(setPiece, chosen, place), isMoving: false, problem: null }
  }

  const hit = findPlayer(setPiece, place, size)
  const target = hit?.position ?? place
  switch (tool) {
    case 'ground-pass':
    case 'high-pass':
      if (!setPiece.ball) return { ...draft, problem: 'Najpierw zaznacz miejsce piłki.' }
      return {
        ...release(draft),
        setPiece: { ...setPiece, passes: [...setPiece.passes, { kind: tool, to: target }] },
        arrows: [...draft.arrows, { kind: 'pass' }],
      }
    case 'run':
      return clickRun(draft, hit, target)
    case 'shot':
      return changeShot(release(draft), {
        position: target,
        // The coach has just said who took the shot. A number typed before is not replaced.
        ...(draft.shot.numberText.trim() === '' &&
          hit?.role === 'attacker' && { numberText: toNumberText(hit.number) }),
      })
    case 'ball':
      if (hit) return choosePlayer(draft, hit)
      return {
        ...release(draft),
        setPiece: { ...setPiece, ball: place },
        // Players come next. A corrected place does not change what the coach was doing.
        tool: setPiece.ball ? 'ball' : 'attacker',
      }
    case 'attacker':
    case 'defender':
    case 'goalkeeper':
      return hit ? choosePlayer(draft, hit) : addPlayer(draft, tool, place, newId)
  }
}

function clickRun(
  draft: SetPieceDraft,
  hit: PlacedPlayer | null,
  to: PitchPosition,
): SetPieceDraft {
  const { setPiece, runnerId: attackerId } = draft
  if (!attackerId) {
    return hit?.role === 'attacker'
      ? { ...release(draft), runnerId: hit.id }
      : { ...release(draft), problem: 'Najpierw kliknij atakującego, który ruszył bez piłki.' }
  }
  // A second click on the same player changes the mind.
  if (hit?.id === attackerId) return release(draft)
  const others = removeRun(draft, attackerId)
  return {
    ...release(others),
    setPiece: { ...setPiece, runs: [...others.setPiece.runs, { attackerId, to }] },
    arrows: [...others.arrows, { kind: 'run', attackerId }],
  }
}

function addPlayer(
  draft: SetPieceDraft,
  role: PlayerRole,
  position: PitchPosition,
  id: string,
): SetPieceDraft {
  const { setPiece } = draft
  if (role === 'goalkeeper') {
    // The only goalkeeper is moved, so a second one never appears.
    return { ...release(draft), setPiece: { ...setPiece, goalkeeper: position } }
  }
  const players = role === 'attacker' ? setPiece.attackers : setPiece.defenders
  if (players.length >= MAX_FIELD_PLAYERS) {
    const name = role === 'attacker' ? 'atakujących' : 'broniących'
    return {
      ...release(draft),
      problem: `Na mapie jest już ${MAX_FIELD_PLAYERS} ${name}, więcej nie może grać w polu.`,
    }
  }
  if (role === 'defender') {
    const defenders = [...setPiece.defenders, { id, position }]
    return { ...release(draft), setPiece: { ...setPiece, defenders } }
  }
  const attackers = [...setPiece.attackers, { id, position, number: null }]
  // Chosen at once, so the number can be typed without another click.
  return { ...release(draft), setPiece: { ...setPiece, attackers }, chosen: { role, id } }
}

function choosePlayer(draft: SetPieceDraft, { role, id, number }: PlacedPlayer): SetPieceDraft {
  return { ...release(draft), chosen: { role, id }, numberText: toNumberText(number) }
}

/** Ends whatever was started with the previous click. */
export function release(draft: SetPieceDraft): SetPieceDraft {
  return {
    ...draft,
    chosen: null,
    numberText: '',
    isMoving: false,
    runnerId: null,
    problem: null,
  }
}

export function startMoving(draft: SetPieceDraft): SetPieceDraft {
  return { ...draft, isMoving: !draft.isMoving, problem: null }
}

/** The nearest one, so players standing side by side can both be chosen. */
function findPlayer(
  setPiece: RivalSetPiece,
  place: PitchPosition,
  size: Match['pitch'],
): PlacedPlayer | null {
  const [nearest] = getPlayers(setPiece)
    .map((player) => ({ player, distance: getMeters(player.position, place, size) }))
    .filter(({ distance }) => distance <= HIT_RADIUS)
    .sort((a, b) => a.distance - b.distance)
  return nearest?.player ?? null
}

/** The run of a moved attacker starts at the new place, because only its end is saved. */
function movePlayer(
  setPiece: RivalSetPiece,
  { role, id }: PlayerRef,
  position: PitchPosition,
): RivalSetPiece {
  if (role === 'goalkeeper') return { ...setPiece, goalkeeper: position }
  const move = <Player extends { id: string }>(player: Player) =>
    player.id === id ? { ...player, position } : player
  return {
    ...setPiece,
    attackers: setPiece.attackers.map(move),
    defenders: setPiece.defenders.map(move),
  }
}

export function removeChosenPlayer(draft: SetPieceDraft): SetPieceDraft {
  const { setPiece, chosen } = draft
  if (!chosen) return draft
  const { role, id } = chosen
  if (role === 'attacker') {
    const withoutRun = removeRun(draft, id)
    return { ...release(withoutRun), setPiece: removeAttacker(withoutRun.setPiece, id) }
  }
  return {
    ...release(draft),
    setPiece:
      role === 'goalkeeper'
        ? { ...setPiece, goalkeeper: null }
        : { ...setPiece, defenders: setPiece.defenders.filter((defender) => defender.id !== id) },
  }
}

/** An empty number means "unknown". An incorrect one stays only in the text field. */
export function setAttackerNumber(draft: SetPieceDraft, numberText: string): SetPieceDraft {
  const next = { ...draft, numberText }
  const parsed = parseChosenNumber(next)
  if ('error' in parsed) return next
  const { setPiece, chosen } = draft
  return {
    ...next,
    setPiece: {
      ...setPiece,
      attackers: setPiece.attackers.map((attacker) =>
        attacker.id === chosen?.id ? { ...attacker, number: parsed.value } : attacker,
      ),
    },
  }
}

export function parseChosenNumber({
  setPiece,
  chosen,
  numberText,
}: SetPieceDraft): Parsed<number | null> {
  const parsed = parseOptionalNumber(numberText)
  if ('error' in parsed || parsed.value === null) return parsed
  const isTaken = setPiece.attackers.some(
    ({ id, number }) => id !== chosen?.id && number === parsed.value,
  )
  return isTaken ? { error: `Numer ${parsed.value} ma już inny atakujący.` } : parsed
}

export function parseOptionalNumber(text: string): Parsed<number | null> {
  const trimmed = text.trim()
  if (trimmed === '') return { value: null }
  const number = /^\d{1,2}$/.test(trimmed) ? Number(trimmed) : 0
  return number > 0 ? { value: number } : { error: 'Wpisz numer od 1 do 99 albo zostaw puste pole.' }
}

export function removeRun(draft: SetPieceDraft, attackerId: string): SetPieceDraft {
  const { setPiece } = draft
  return {
    ...draft,
    setPiece: { ...setPiece, runs: setPiece.runs.filter((run) => run.attackerId !== attackerId) },
    arrows: draft.arrows.filter((arrow) => arrow.kind === 'pass' || arrow.attackerId !== attackerId),
  }
}

/** The next pass then starts where the removed one started. */
export function removePass(draft: SetPieceDraft, index: number): SetPieceDraft {
  const { setPiece, arrows } = draft
  // Passes were drawn in their own order, so the same one is found among all arrows.
  const drawnIndex = arrows.flatMap(({ kind }, place) => (kind === 'pass' ? [place] : []))[index]
  return {
    ...draft,
    setPiece: { ...setPiece, passes: setPiece.passes.filter((_, place) => place !== index) },
    arrows: arrows.filter((_, place) => place !== drawnIndex),
  }
}

/** Removes the arrow drawn last, or only forgets the attacker chosen for a run. */
export function undoArrow(draft: SetPieceDraft): SetPieceDraft {
  if (draft.runnerId) return release(draft)
  const last = draft.arrows.at(-1)
  if (!last) return draft
  return release(
    last.kind === 'pass'
      ? removePass(draft, draft.setPiece.passes.length - 1)
      : removeRun(draft, last.attackerId),
  )
}

export type MissingSetPiecePart = 'kind' | 'ball' | 'shot-position' | 'shot-result'

/** All required parts that are still empty; finishDraft names only the first one. */
export function findMissingParts({
  setPiece,
  endingKind,
  shot,
}: SetPieceDraft): MissingSetPiecePart[] {
  const missing: MissingSetPiecePart[] = []
  if (!setPiece.kind) missing.push('kind')
  if (!setPiece.ball) missing.push('ball')
  if (endingKind === 'shot') {
    if (!shot.position) missing.push('shot-position')
    if (!shot.result) missing.push('shot-result')
  }
  return missing
}

/** The set piece ready to be saved, or what is missing. */
export function finishDraft(draft: SetPieceDraft): Parsed<RivalSetPiece> {
  const { setPiece } = draft
  if (!setPiece.kind) return { error: 'Wybierz rodzaj stałego fragmentu.' }
  if (!setPiece.ball) return { error: 'Kliknij na mapie miejsce piłki.' }
  const number = draft.chosen?.role === 'attacker' ? parseChosenNumber(draft) : { value: null }
  if ('error' in number) return number
  const ending = finishEnding(draft)
  if ('error' in ending) return ending
  const time = parseOptionalTime(draft.timeText)
  if ('error' in time) return time
  return {
    value: { ...setPiece, seconds: time.value, ending: ending.value, note: setPiece.note.trim() },
  }
}

function finishEnding({ endingKind, shot }: SetPieceDraft): Parsed<Ending | null> {
  if (endingKind !== 'shot') return { value: endingKind && { kind: endingKind } }
  const { position, result } = shot
  if (!position) return { error: 'Kliknij na mapie miejsce strzału.' }
  if (!result) return { error: 'Wybierz wynik strzału.' }
  // Nobody in the attacking team scored an own goal.
  const number = result === 'own-goal' ? { value: null } : parseOptionalNumber(shot.numberText)
  if ('error' in number) return number
  return {
    value: {
      kind: 'shot',
      shot: { position, playerNumber: number.value, result, ...fitAim(result, shot) },
    },
  }
}

/** As it would be drawn now: also a shot without a result, and without the aim that does not fit. */
export function getDrawnShot({ endingKind, shot }: SetPieceDraft): DrawnRivalShot | null {
  if (endingKind !== 'shot' || !shot.position) return null
  return {
    position: shot.position,
    result: shot.result,
    aim: canHaveAim(shot.result) ? fitAim(shot.result, shot).aim : null,
  }
}

export function getDrawnSavedShot(setPiece: RivalSetPiece): DrawnRivalShot | null {
  return getDrawnShot(editSetPiece(setPiece))
}

export type DrawnRivalShot = Pick<ShotDraft, 'result' | 'aim'> & { position: PitchPosition }

function isSame(a: PlayerRef, b: PlayerRef): boolean {
  return a.role === b.role && a.id === b.id
}

function toNumberText(number: number | null): string {
  return number === null ? '' : String(number)
}
