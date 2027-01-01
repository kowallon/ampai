import { describe, expect, test } from 'vitest'
import {
  acceptAssistHint,
  findDifferentPass,
  getAssistCarry,
  getAssistHint,
  getDraftCarry,
  getScreenCarry,
} from './assistHints'
import {
  correctStep,
  createAttack,
  editAttack,
  finishCorrection,
  getStepPlayerNumbers,
  pickAttackPlace,
  removeStep,
  setAttackPick,
  setAttackTeam,
  setStepPlayer,
  undoStep,
  type AttackDraft,
  type AttackPick,
} from './attackDraft'
import { getDrawnSteps, getLastPass } from './attackSteps'
import { filterAttacks, getReportAttacks } from './attacks'
import { createMatch, type Attack, type AttackStep, type Match, type Shot } from './match'
import { createEvent, editEvent } from './matchEvents'

const pass = (x: number, y: number, playerNumber: number | null = null): AttackStep => ({
  kind: 'ground-pass',
  to: { x, y },
  playerNumber,
})
const recovery: AttackStep = { kind: 'recovery', at: { x: 50, y: 50 }, playerNumber: null }
const dribble: AttackStep = { kind: 'dribble', to: { x: 88, y: 40 }, playerNumber: 9 }
const run: AttackStep = {
  kind: 'run',
  from: { x: 10, y: 10 },
  to: { x: 20, y: 20 },
  playerNumber: null,
}
const goal: Shot = {
  id: 'gol',
  type: 'shot',
  seconds: 600,
  team: 'home',
  position: { x: 90, y: 40 },
  note: '',
  source: 'human',
  approved: true,
  highlighted: false,
  playerNumber: 9,
  result: 'goal',
  setPieceId: null,
  assist: { kind: 'none' },
  aim: null,
  aimHeight: null,
  goalkeeperHand: null,
}
const attack: Attack = {
  id: 'akcja',
  startSeconds: 590,
  end: { kind: 'shot', shotId: 'gol' },
  team: 'home',
  startKind: 'recovery',
  startPosition: { x: 30, y: 20 },
  attackType: null,
  steps: [pass(60, 30, 7), dribble],
  note: '',
  source: 'human',
  approved: true,
}

/** The home team attacks right in the first half and left in the second one. */
function matchWith(changes: Partial<Match> = {}): Match {
  const match = createMatch('mecz-1', '2026-12-28')
  Object.assign(match.halves[0], { startSeconds: 100, endSeconds: 1300 })
  Object.assign(match.halves[1], { startSeconds: 2000, endSeconds: 3200 })
  match.teams.home.players = [7, 9].map((number) => ({ number, position: null }))
  return { ...match, events: [goal], attacks: [attack], ...changes }
}

const places = (steps: AttackStep[]) =>
  getDrawnSteps({ startPosition: { x: 30, y: 20 }, steps }).map(({ number, from, to }) => [
    number,
    from.x,
    to.x,
  ])

describe('kroki do narysowania', () => {
  test('krok zaczyna się tam, gdzie skończył się poprzedni, a ruch bez piłki jej nie przesuwa', () => {
    expect(places([pass(40, 0), run, pass(70, 0), recovery, dribble])).toEqual([
      [1, 30, 40],
      [null, 10, 20],
      [2, 40, 70],
      [3, 50, 50],
      [4, 50, 88],
    ])
  })

  test('bez kroków albo bez początku nie ma czego rysować', () => {
    expect(places([])).toEqual([])
    expect(getDrawnSteps({ startPosition: null, steps: [pass(40, 0)] })).toEqual([])
  })
})

test.each<[string, AttackStep[], number | null | undefined, number | undefined]>([
  ['z początku akcji', [pass(60, 30, 7)], 7, 30],
  ['po nim prowadzenie i ruch bez piłki', [pass(60, 30, 7), dribble, run], 7, 30],
  ['ostatnie z dwóch', [pass(60, 30, 7), pass(70, 30)], null, 60],
  ['potem odbiór', [pass(60, 30, 7), recovery, dribble], undefined, undefined],
  ['bez podań', [dribble], undefined, undefined],
])('ostatnie podanie: %s', (_name, steps, playerNumber, x) => {
  const last = getLastPass({ startPosition: { x: 30, y: 20 }, steps })
  expect([last?.playerNumber, last?.position.x]).toEqual([playerNumber, x])
})

const at = (x: number, y: number) => ({ x, y })
const lead = (x: number, y: number): AttackStep => ({ kind: 'dribble', to: at(x, y), playerNumber: 9 })

test.each<[string, AttackStep[], { x: number; y: number }[]]>([
  ['strzał prosto z podania', [pass(60, 30)], []],
  ['jedno prowadzenie', [pass(60, 30), lead(88, 40)], [at(60, 30)]],
  ['kilka prowadzeń', [pass(60, 30), lead(70, 50), run, lead(88, 40)], [at(60, 30), at(70, 50)]],
  ['prowadzenie tylko przed podaniem', [lead(40, 20), pass(60, 30)], []],
])('prowadzenie po ostatnim podaniu: %s', (_name, steps, carry) => {
  expect(getLastPass({ startPosition: at(30, 20), steps })?.carry).toEqual(carry)
})

describe('prowadzenie między asystą a golem', () => {
  const assist = { kind: 'pass', playerNumber: 7, position: at(30, 20) } as const
  const assisted: Shot = { ...goal, assist }
  const carryOf = (shot: Shot, attacks = [attack]) =>
    getAssistCarry(matchWith({ events: [shot], attacks }), shot)

  test('jest pokazane tylko wtedy, gdy asysta zgadza się z rysunkiem', () => {
    expect(carryOf(assisted)).toEqual([at(60, 30)])
    expect(carryOf({ ...goal, assist: { ...assist, playerNumber: 8 } })).toEqual([])
    expect(carryOf({ ...goal, assist: { ...assist, position: at(80, 90) } })).toEqual([])
    expect(carryOf(goal)).toEqual([])
    expect(carryOf(assisted, [])).toEqual([])
    expect(carryOf(assisted, [{ ...attack, steps: [pass(60, 30, 7), recovery, dribble] }])).toEqual([])
  })

  test('pojawia się w formularzu od razu po przyjęciu podpowiedzi', () => {
    const match = matchWith()
    const draft = editEvent(match, goal)
    expect(getDraftCarry(match, draft)).toEqual([])
    const accepted = acceptAssistHint(draft, getAssistHint(match, draft)!)
    expect(getDraftCarry(match, accepted)).toEqual([at(60, 30)])
    expect(getDraftCarry(match, { ...accepted, shotResult: 'saved' })).toEqual([])
  })

  test('w drugiej połowie na boisku jest obrócone, a na mapie strzałów nie', () => {
    const late = { ...assisted, seconds: 2110 }
    const match = matchWith({ events: [late], attacks: [{ ...attack, startSeconds: 2100 }] })
    expect(getScreenCarry(match, late)).toEqual([at(40, 70)])
    expect(getDraftCarry(match, editEvent(match, late))).toEqual([at(40, 70)])
    expect(getAssistCarry(match, late)).toEqual([at(60, 30)])
  })
})

const draw = (draft: AttackDraft, target: AttackPick, ...clicks: [x: number, y: number][]) =>
  clicks.reduce(
    (current, [x, y]) => pickAttackPlace(current, { x, y }),
    setAttackPick(draft, target),
  )

describe('układanie przebiegu', () => {
  const empty = () => editAttack(matchWith(), { ...attack, startPosition: null, steps: [] })

  test('pierwsze kliknięcie to zawsze początek, a następne dodają kroki', () => {
    const draft = draw(empty(), 'dribble', [30, 20], [50, 20])
    expect(draft.startPosition).toEqual({ x: 30, y: 20 })
    expect(draft.steps).toEqual([pass(50, 20)])
  })

  test('ruch bez piłki ma dwa kliknięcia i bez drugiego nie da się zapisać', () => {
    const half = draw(draw(empty(), 'start', [30, 20]), 'run', [10, 10])
    expect(half.steps).toEqual([])
    expect(createAttack(matchWith(), half, '')).toHaveProperty(
      'error',
      expect.stringContaining('Ruch bez piłki nie ma końca'),
    )
    expect(undoStep(half)).toMatchObject({ steps: [], runFrom: null })
    expect(pickAttackPlace(half, { x: 20, y: 20 }).steps).toEqual([run])
  })

  test('usunięcie środkowego kroku łączy następny z poprzednim', () => {
    const draft = editAttack(matchWith(), { ...attack, steps: [pass(40, 0), pass(60, 0), pass(80, 0)] })
    expect(places(removeStep(draft, 1).steps)).toEqual([
      [1, 30, 40],
      [2, 40, 80],
    ])
  })

  test('poprawienie kroku zmienia jego miejsce lub rodzaj, a zostawia zawodnika i resztę', () => {
    const draft = correctStep(editAttack(matchWith(), attack), 0)
    const moved = pickAttackPlace(draft, { x: 55, y: 35 })
    expect(moved.steps).toEqual([pass(55, 35, 7), dribble])
    expect(setAttackPick(moved, 'run').steps[0]).toEqual({
      kind: 'run',
      from: { x: 30, y: 20 },
      to: { x: 55, y: 35 },
      playerNumber: 7,
    })
    // After the correction a click adds a step again.
    expect(pickAttackPlace(finishCorrection(moved), { x: 90, y: 0 }).steps).toHaveLength(3)
  })

  test('zawodnik dotyczy poprawianego albo ostatniego kroku, a drugi wybór go cofa', () => {
    const draft = editAttack(matchWith(), attack)
    expect(setStepPlayer(draft, 7).steps[1]).toMatchObject({ playerNumber: 7 })
    expect(setStepPlayer(draft, 9).steps[1]).toMatchObject({ playerNumber: null })
    expect(setStepPlayer(correctStep(draft, 0), 9).steps[0]).toMatchObject({ playerNumber: 9 })
  })

  test('zapisany numer spoza składu zostaje do wyboru, a po zmianie drużyny znika', () => {
    const match = matchWith()
    const draft = editAttack(match, { ...attack, steps: [pass(60, 30, 99)] })
    expect(getStepPlayerNumbers(match, draft)).toEqual([7, 9, 99])
    expect(getStepPlayerNumbers(match, setAttackTeam(match, draft, 'away'))).toEqual([])
  })

  test.each([
    ['home', 590, false],
    ['away', 590, true],
    ['home', 2100, true],
    ['away', 2100, false],
  ] as const)('%s w %i s: miejsca są zapisane z atakiem w prawo', (team, startSeconds, turned) => {
    const match = matchWith({ events: [], attacks: [] })
    const old: Attack = {
      ...attack,
      team,
      startSeconds,
      startPosition: null,
      steps: [],
      end: { kind: 'no-shot', seconds: startSeconds + 5, reason: null },
    }
    let draft = draw(editAttack(match, old), 'start', [30, 20])
    draft = draw(draft, 'high-pass', [60, 10])
    draft = draw(draft, 'run', [40, 40], [70, 45])
    draft = draw(draft, 'recovery', [65, 15])
    const created = createAttack(match, draft, '')
    if ('error' in created) throw new Error(created.error)
    const at = (x: number, y: number) => (turned ? { x: 100 - x, y: 100 - y } : { x, y })
    expect(created.value).toMatchObject({
      startPosition: at(30, 20),
      steps: [{ to: at(60, 10) }, { from: at(40, 40), to: at(70, 45) }, { at: at(65, 15) }],
    })
    // Opened again, it is where it was clicked.
    expect(editAttack(match, created.value).steps).toEqual(draft.steps)
  })
})

describe('podpowiedź asysty', () => {
  test('różnica jest widoczna, a po przyjęciu podpowiedzi znika i trafia do gola', () => {
    const match = matchWith()
    expect(findDifferentPass(match, attack)).toMatchObject({ playerNumber: 7 })
    const draft = editEvent(match, goal)
    const hint = getAssistHint(match, draft)!
    const accepted = acceptAssistHint(draft, hint)
    expect(getAssistHint(match, accepted)).toBeNull()
    const event = createEvent(match, accepted, '')
    expect(event).toMatchObject({
      value: { assist: { kind: 'pass', playerNumber: 7, position: { x: 30, y: 20 } } },
    })
  })

  test('w drugiej połowie miejsce podpowiedzi jest obrócone jak widok', () => {
    const late = { ...goal, seconds: 2110 }
    const match = matchWith({ events: [late], attacks: [{ ...attack, startSeconds: 2100 }] })
    expect(getAssistHint(match, editEvent(match, late))?.position).toEqual({ x: 70, y: 80 })
  })

  const saved = (assist: Shot['assist'], steps = attack.steps, result: Shot['result'] = 'goal') =>
    findDifferentPass(
      matchWith({ events: [{ ...goal, assist, result }] }),
      { ...attack, steps },
    ) !== null
  const near = { x: 33, y: 22 }

  test.each<[string, boolean, boolean]>([
    ['ten sam podający i miejsce obok', saved({ kind: 'pass', playerNumber: 7, position: near }), false],
    ['inny podający', saved({ kind: 'pass', playerNumber: 8, position: near }), true],
    ['inne miejsce', saved({ kind: 'pass', playerNumber: 7, position: { x: 80, y: 90 } }), true],
    ['asysta nieuzupełniona', saved(null), true],
    ['na rysunku brak numeru', saved({ kind: 'pass', playerNumber: 8, position: near }, [pass(60, 30)]), false],
    ['akcja bez podań', saved({ kind: 'none' }, [dribble]), false],
    ['strzał bez gola', saved(null, attack.steps, 'saved'), false],
  ])('%s', (_name, isDifferent, expected) => {
    expect(isDifferent).toBe(expected)
  })

  test('strzelec na rysunku nie jest podpowiadany jako podający', () => {
    const match = matchWith({ attacks: [{ ...attack, steps: [pass(60, 30, 9)] }] })
    const draft = editEvent(match, goal)
    const hint = getAssistHint(match, draft)!
    expect(hint.playerNumber).toBeNull()
    expect(getAssistHint(match, acceptAssistHint(draft, hint))).toBeNull()
  })
})

test('do raportu trafiają tylko dokończone akcje pokazanych drużyn, a efekt wybiera z nich', () => {
  const save: Shot = { ...goal, id: 'obrona', result: 'saved' }
  const ownGoal: Shot = { ...goal, id: 'samoboj', result: 'own-goal' }
  const to = (id: string, startSeconds: number, shotId: string | null, team: 'home' | 'away'): Attack => ({
    ...attack,
    id,
    startSeconds,
    team,
    end: shotId
      ? { kind: 'shot', shotId }
      : { kind: 'no-shot', seconds: startSeconds, reason: null },
  })
  const attacks = [
    to('d', 800, null, 'away'),
    to('a', 500, 'gol', 'home'),
    to('b', 550, 'obrona', 'home'),
    to('c', 580, 'samoboj', 'home'),
    { ...attack, id: 'niedokończona', startPosition: null },
    { ...attack, id: 'trwa', end: null },
  ]
  const events = [goal, save, ownGoal]
  const ids = (shown: Attack[]) => shown.map(({ id }) => id).join('')
  const all = getReportAttacks(attacks, ['home', 'away'])

  expect(ids(all)).toBe('abcd')
  expect(ids(getReportAttacks(attacks, ['home']))).toBe('abc')
  expect(
    (['all', 'goal', 'shot', 'no-shot'] as const).map((filter) =>
      ids(filterAttacks(events, all, filter)),
    ),
  ).toEqual(['abcd', 'ac', 'b', 'd'])
})
