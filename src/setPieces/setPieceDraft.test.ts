import { expect, test } from 'vitest'
import type { PitchPosition } from '../match/match'
import { fullSetPiece } from './sampleRival'
import {
  changeShot,
  clickMap,
  editSetPiece,
  findMissingParts,
  finishDraft,
  getChosenPlayer,
  getDrawnShot,
  removeChosenPlayer,
  removePass,
  setAttackerNumber,
  setEnding,
  setTool,
  startDraft,
  startMoving,
  undoArrow,
  type SetPieceDraft,
  type Tool,
} from './setPieceDraft'

const size = { lengthMeters: 60, widthMeters: 40 }
let lastId = 0
const at = (x: number, y: number): PitchPosition => ({ x, y })
const click = (draft: SetPieceDraft, place: PitchPosition) =>
  clickMap(draft, place, size, `id-${++lastId}`)
const clickWith = (draft: SetPieceDraft, tool: Tool, ...places: PitchPosition[]) =>
  places.reduce(click, setTool(draft, tool))

const corner = at(100, 0)
function withBall(): SetPieceDraft {
  const draft = click(startDraft('s', 'mecz', 10), corner)
  return { ...draft, setPiece: { ...draft.setPiece, kind: 'corner' } }
}
function finish(draft: SetPieceDraft) {
  const finished = finishDraft(draft)
  if ('error' in finished) throw new Error(finished.error)
  return finished.value
}

test('otwarcie i zapis bez zmian daje ten sam fragment', () => {
  const setPiece = fullSetPiece('s1', 'nowy', 900)
  expect(finish(editSetPiece(setPiece))).toEqual(setPiece)
})

test('brakujące części są wymienione wszystkie naraz, a strzał tylko wtedy, gdy padł', () => {
  const draft = startDraft('s', 'mecz', null)
  expect(findMissingParts(draft)).toEqual(['kind', 'ball'])
  expect(findMissingParts(setEnding(draft, 'shot'))).toEqual([
    'kind',
    'ball',
    'shot-position',
    'shot-result',
  ])
  expect(findMissingParts(withBall())).toEqual([])
})

test('zapis wymaga rodzaju i miejsca piłki', () => {
  const draft = startDraft('s', 'mecz', null)
  expect(finishDraft(draft)).toEqual({ error: 'Wybierz rodzaj stałego fragmentu.' })
  expect(finishDraft({ ...draft, setPiece: { ...draft.setPiece, kind: 'kick-in' } })).toEqual({
    error: 'Kliknij na mapie miejsce piłki.',
  })
  expect(finish(withBall())).toMatchObject({ kind: 'corner', ball: corner, seconds: 10 })
})

test('po piłce kliknięcia dodają atakujących, a poprawiona piłka nie zmienia narzędzia', () => {
  const draft = withBall()
  expect(draft.tool).toBe('attacker')
  const corrected = clickWith(draft, 'ball', at(100, 100))
  expect(corrected.tool).toBe('ball')
  expect(corrected.setPiece.ball).toEqual(at(100, 100))
})

test('numer: jedno- i dwucyfrowy, pusty, błędny i powtórzony', () => {
  let draft = setAttackerNumber(click(withBall(), at(90, 30)), '7')
  draft = setAttackerNumber(click(draft, at(90, 60)), '10')
  draft = click(draft, at(80, 50))
  expect(draft.setPiece.attackers.map(({ number }) => number)).toEqual([7, 10, null])

  for (const wrong of ['7', '0', '100', 'x']) {
    const typed = setAttackerNumber(draft, wrong)
    expect(typed.setPiece).toEqual(draft.setPiece)
    expect(finishDraft(typed)).toHaveProperty('error')
  }
  expect(setAttackerNumber(setAttackerNumber(draft, '5'), '').setPiece).toEqual(draft.setPiece)
})

test('siódmy atakujący i broniący dają komunikat i się nie dodają', () => {
  const places = [10, 25, 40, 55, 70, 85, 99].map((y) => at(80, y))
  const attackers = clickWith(withBall(), 'attacker', ...places)
  expect(attackers.setPiece.attackers).toHaveLength(6)
  expect(attackers.problem).toMatch(/już 6 atakujących/)

  const defenders = clickWith(withBall(), 'defender', ...places)
  expect(defenders.setPiece.defenders).toHaveLength(6)
  expect(defenders.problem).toMatch(/już 6 broniących/)
  expect(setTool(defenders, 'attacker').problem).toBeNull()
})

test('drugie miejsce bramkarza przesuwa go', () => {
  const draft = clickWith(withBall(), 'goalkeeper', at(99, 50), at(98, 40))
  expect(draft.setPiece.goalkeeper).toEqual(at(98, 40))
  expect(removeChosenPlayer(click(draft, at(98, 40))).setPiece.goalkeeper).toBeNull()
})

test('z dwóch zawodników stojących blisko wybiera się bliższego', () => {
  let draft = clickWith(withBall(), 'defender', at(90, 40), at(90, 50))
  // Moved next to the first one, 0.8 m away.
  draft = click(startMoving(click(draft, at(90, 50))), at(90, 42))
  const [first, second] = draft.setPiece.defenders
  expect(getChosenPlayer(click(draft, at(90, 40.8)))?.id).toBe(first!.id)
  expect(getChosenPlayer(click(draft, at(90, 41.4)))?.id).toBe(second!.id)
  expect(draft.setPiece.defenders).toHaveLength(2)
})

test('mur: broniących można stawiać obok siebie co nieco ponad metr', () => {
  const draft = clickWith(withBall(), 'defender', at(85, 45), at(85, 48), at(85, 51))
  expect(draft.setPiece.defenders).toHaveLength(3)
})

test('przesunięcie zmienia tylko miejsce zawodnika i nie dodaje nowego', () => {
  const setPiece = fullSetPiece('s1', 'nowy', 900)
  const chosen = click(editSetPiece(setPiece), at(90, 40))
  const moved = click(startMoving(chosen), at(70, 20))
  const [first, second] = setPiece.attackers
  expect(moved.setPiece).toEqual({
    ...setPiece,
    attackers: [{ ...first, position: at(70, 20) }, second],
  })
  expect(moved.isMoving).toBe(false)
})

test('krótkie rozegranie: podania w kolejności, a kliknięcie w zawodnika kończy je u niego', () => {
  let draft = click(withBall(), at(90, 40))
  draft = clickWith(draft, 'ground-pass', at(92, 10))
  draft = clickWith(draft, 'high-pass', at(90.5, 41))
  expect(draft.setPiece.passes).toEqual([
    { kind: 'ground-pass', to: at(92, 10) },
    { kind: 'high-pass', to: at(90, 40) },
  ])
  expect(removePass(draft, 0).setPiece.passes).toEqual([{ kind: 'high-pass', to: at(90, 40) }])
})

test('podanie bez piłki daje komunikat', () => {
  const draft = clickWith(startDraft('s', 'mecz', null), 'ground-pass', at(90, 40))
  expect(draft.problem).toMatch(/miejsce piłki/)
  expect(draft.setPiece.passes).toEqual([])
})

test('ruch zaczyna się od atakującego, a nowy zastępuje poprzedni', () => {
  let draft = click(withBall(), at(80, 40))
  const attackerId = draft.setPiece.attackers[0]!.id
  expect(clickWith(draft, 'run', at(60, 60)).problem).toMatch(/kliknij atakującego/)
  draft = clickWith(draft, 'run', at(80, 40), at(95, 45))
  expect(draft.setPiece.runs).toEqual([{ attackerId, to: at(95, 45) }])
  draft = clickWith(draft, 'run', at(80, 40), at(95, 60))
  expect(draft.setPiece.runs).toEqual([{ attackerId, to: at(95, 60) }])
  // The second click on the same player only takes the choice back.
  expect(clickWith(draft, 'run', at(80, 40), at(80, 40)).setPiece).toEqual(draft.setPiece)

  const removed = removeChosenPlayer(clickWith(draft, 'attacker', at(80, 40)))
  expect(removed.setPiece).toMatchObject({ attackers: [], runs: [] })
  expect(removed.arrows).toEqual([])
})

test('cofanie usuwa strzałki od ostatnio narysowanej', () => {
  let draft = click(withBall(), at(80, 40))
  draft = clickWith(draft, 'ground-pass', at(92, 10))
  draft = clickWith(draft, 'run', at(80, 40), at(95, 45))
  draft = clickWith(draft, 'high-pass', at(95, 60))
  const counts = [draft]
  for (let step = 0; step < 4; step += 1) counts.push(undoArrow(counts.at(-1)!))
  expect(counts.map(({ setPiece }) => [setPiece.passes.length, setPiece.runs.length])).toEqual([
    [2, 1],
    [1, 1],
    [1, 0],
    [0, 0],
    [0, 0],
  ])
  const started = clickWith(draft, 'run', at(80, 40))
  expect(undoArrow(started)).toMatchObject({ runnerId: null, setPiece: draft.setPiece })
})

test('strzał wymaga miejsca i wyniku, a numer bierze od klikniętego zawodnika', () => {
  let draft = setAttackerNumber(click(withBall(), at(90, 40)), '9')
  draft = setEnding(draft, 'shot')
  expect(finishDraft(draft)).toEqual({ error: 'Kliknij na mapie miejsce strzału.' })
  draft = click(draft, at(90, 41))
  expect(finishDraft(draft)).toEqual({ error: 'Wybierz wynik strzału.' })
  expect(getDrawnShot(draft)).toEqual({ position: at(90, 40), result: null, aim: null })

  draft = changeShot(draft, { result: 'goal', aim: 20, aimHeight: 30 })
  expect(finish(draft).ending).toEqual({
    kind: 'shot',
    shot: { position: at(90, 40), playerNumber: 9, result: 'goal', aim: 20, aimHeight: 30 },
  })
  expect(finishDraft(changeShot(draft, { numberText: '0' }))).toHaveProperty('error')
})

test('zablokowany nie ma celu, samobój nie ma też strzelca', () => {
  const draft = editSetPiece(fullSetPiece('s1', 'nowy', 900))
  expect(finish(changeShot(draft, { result: 'blocked' })).ending).toMatchObject({
    shot: { playerNumber: 7, aim: null, aimHeight: null },
  })
  expect(finish(changeShot(draft, { result: 'own-goal' })).ending).toMatchObject({
    shot: { playerNumber: null, aim: null, aimHeight: null },
  })
})

test('strata nie zostawia strzału, a drugie kliknięcie cofa odpowiedź', () => {
  const draft = setEnding(editSetPiece(fullSetPiece('s1', 'nowy', 900)), 'lost')
  expect(finish(draft).ending).toEqual({ kind: 'lost' })
  expect(getDrawnShot(draft)).toBeNull()
  expect(finish(setEnding(draft, 'lost')).ending).toBeNull()
  // A click on the map must not mark a shot that is not there.
  expect(setEnding(setEnding(draft, 'shot'), 'kept').tool).toBe('attacker')
})
