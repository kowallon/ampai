import { describe, expect, test } from 'vitest'
import {
  createAttack,
  editAttack,
  getShotOptions,
  pickStart,
  setAttackShot,
  setAttackTeam,
  startAttackOfShot,
} from './attackDraft'
import {
  getAttackOption,
  getLinkedAttack,
  getMissingParts,
  linkShot,
  releaseShot,
  toggleAttack,
} from './attacks'
import { changeHalves } from './eventPlaces'
import { createMatch, type Attack, type Match, type Shot } from './match'
import { editEvent, startDraft } from './matchEvents'
import { findTimeProblem } from './matchRules'
import { calculateStats } from './statistics'

function attackWith(changes: Partial<Attack> = {}): Attack {
  return {
    id: 'akcja',
    startSeconds: 590,
    end: { kind: 'shot', shotId: 'strzal' },
    team: 'home',
    startKind: 'recovery',
    startPosition: { x: 30, y: 20 },
    attackType: 'counter',
    steps: [
      { kind: 'ground-pass', to: { x: 50, y: 10 }, playerNumber: 7 },
      { kind: 'run', from: { x: 40, y: 60 }, to: { x: 80, y: 70 }, playerNumber: null },
      { kind: 'recovery', at: { x: 55, y: 15 }, playerNumber: null },
    ],
    note: 'Szybko',
    source: 'human',
    approved: true,
    ...changes,
  }
}

function shotWith(changes: Partial<Shot> = {}): Shot {
  return {
    id: 'strzal',
    type: 'shot',
    seconds: 600,
    team: 'home',
    position: { x: 90, y: 40 },
    note: '',
    source: 'human',
    approved: true,
    highlighted: false,
    playerNumber: 7,
    result: 'saved',
    setPieceId: null,
    assist: null,
    aim: null,
    aimHeight: null,
    goalkeeperHand: null,
    ...changes,
  }
}

/** The halves last from 100 to 1300 and from 2000 to 3200 seconds. */
function matchWith(changes: Partial<Match> = {}): Match {
  const match = createMatch('mecz-1', '2026-12-28')
  Object.assign(match.halves[0], { startSeconds: 100, endSeconds: 1300 })
  Object.assign(match.halves[1], { startSeconds: 2000, endSeconds: 3200 })
  return { ...match, events: [shotWith()], attacks: [attackWith()], ...changes }
}

const noShot = (seconds: number) => ({ kind: 'no-shot', seconds, reason: null }) as const
const pause = (startSeconds: number, endSeconds: number | null) => ({
  id: `przerwa-${startSeconds}`,
  startSeconds,
  endSeconds,
  reason: null,
})

describe('czas akcji', () => {
  test.each<[string, Partial<Attack>]>([
    ['zakończona strzałem', {}],
    ['początek w sekundzie strzału', { startSeconds: 600 }],
    ['trwająca', { end: null }],
    ['cała połowa', { startSeconds: 100, end: noShot(1300) }],
  ])('poprawna: %s', (_name, changes) => {
    expect(findTimeProblem(matchWith({ attacks: [attackWith(changes)] }))).toBeNull()
  })

  test.each<[string, Partial<Attack>, string]>([
    ['początek po strzale', { startSeconds: 601 }, 'nie może być po strzale (10:00)'],
    ['koniec przed początkiem', { end: noShot(580) }, 'nie może być przed jej początkiem'],
    ['przez dwie połowy', { end: noShot(2100) }, 'nie mieści się w jednej połowie'],
    ['koniec po połowie', { end: noShot(1301) }, 'nie mieści się w jednej połowie'],
    ['początek poza połową', { startSeconds: 50 }, 'poza połową'],
  ])('odrzucana: %s', (_name, changes, message) => {
    expect(findTimeProblem(matchWith({ attacks: [attackWith(changes)] }))).toContain(message)
  })

  test.each<[string, number, number, boolean]>([
    ['w środku akcji', 592, 598, false],
    ['przez całą akcję', 590, 600, false],
    ['zachodzi na początek', 580, 591, false],
    ['kończy się z początkiem akcji', 580, 590, true],
    ['zaczyna się w sekundzie strzału', 600, 620, true],
  ])('przerwa: %s', (_name, start, end, isCorrect) => {
    const problem = findTimeProblem(matchWith({ breaks: [pause(start, end)] }))
    if (isCorrect) expect(problem).toBeNull()
    else expect(problem).toContain('zachodzi na przerwę')
  })

  test('zmiana połowy nie może zostawić akcji poza grą', () => {
    const match = matchWith({ events: [], attacks: [attackWith({ end: null })] })
    const [first, second] = match.halves
    expect(findTimeProblem({ ...match, halves: [{ ...first, startSeconds: 595 }, second] })).toContain(
      'Kluczowa akcja od 9:50',
    )
  })
})

test('zmiana kierunku ataku obraca początek i wszystkie kroki razem, a druga zmiana je przywraca', () => {
  const match = matchWith()
  const [first, second] = match.halves
  const changed = changeHalves(match, [{ ...first, homeAttacks: 'left' }, second])

  expect(changed.attacks[0]).toEqual(
    attackWith({
      startPosition: { x: 70, y: 80 },
      steps: [
        { kind: 'ground-pass', to: { x: 50, y: 90 }, playerNumber: 7 },
        { kind: 'run', from: { x: 60, y: 40 }, to: { x: 20, y: 30 }, playerNumber: null },
        { kind: 'recovery', at: { x: 45, y: 85 }, playerNumber: null },
      ],
    }),
  )
  expect(changeHalves(changed, match.halves)).toEqual(match)
})

test('statystyki meczu są takie same z akcjami i bez nich', () => {
  const match = matchWith()
  const without = { ...match, attacks: [] }
  expect(calculateStats(match)).toEqual(calculateStats(without))
})

describe('początek i koniec', () => {
  test('pierwszy raz zaczyna akcję, drugi kończy ją bez strzału', () => {
    const match = matchWith({ attacks: [] })
    const started = toggleAttack(match, 500.9, 'nowa')
    expect(started).toMatchObject({ value: { id: 'nowa', startSeconds: 500, end: null, team: null } })
    if ('error' in started) return

    const ended = toggleAttack({ ...match, attacks: [started.value] }, 510.2, 'inna')
    expect(ended).toEqual({ value: { ...started.value, end: noShot(510) } })
  })

  test.each<[string, Partial<Match>, number, string]>([
    ['początek poza grą', { attacks: [] }, 1500, 'nie trwa żadna połowa'],
    ['początek w trwającej przerwie', { attacks: [], breaks: [pause(400, null)] }, 450, 'Trwa przerwa'],
    ['koniec przed początkiem', { attacks: [attackWith({ end: null })] }, 580, 'przed jej początkiem'],
    ['koniec w 2. połowie', { attacks: [attackWith({ end: null })] }, 2100, 'jednej połowie'],
    [
      'koniec w trwającej przerwie',
      { attacks: [attackWith({ end: null })], breaks: [pause(595, null)] },
      599,
      'Trwa przerwa',
    ],
  ])('odrzucane: %s', (_name, changes, time, message) => {
    const result = toggleAttack(matchWith(changes), time, 'nowa')
    expect('error' in result && result.error).toContain(message)
  })

  test('brakujące części świeżo zaczętej akcji', () => {
    const attack = attackWith({ team: null, startKind: null, startPosition: null, end: null })
    expect(getMissingParts(attack)).toEqual(['drużyna', 'rodzaj początku', 'miejsce początku', 'efekt'])
    expect(getMissingParts(attackWith({ attackType: null, steps: [], note: '' }))).toEqual([])
  })
})

describe('połączenie ze strzałem', () => {
  function draftAt(match: Match, seconds: number, team: 'home' | 'away' = 'home') {
    const started = startDraft(match, 'shot', seconds)
    if ('error' in started) throw new Error(started.error)
    return { ...started.value, team }
  }

  test('trwająca akcja jest proponowana, ale nie łączy się bez potwierdzenia', () => {
    const match = matchWith({ events: [], attacks: [attackWith({ end: null })] })
    const draft = draftAt(match, 600)

    expect(getAttackOption(match, draft)?.id).toBe('akcja')
    expect(getLinkedAttack(match, draft)).toBeNull()
    expect(getLinkedAttack(match, { ...draft, attackId: 'akcja' })?.id).toBe('akcja')
  })

  test.each<[string, Partial<Match>, number, 'home' | 'away']>([
    ['druga drużyna', {}, 600, 'away'],
    ['strzał przed początkiem', {}, 580, 'home'],
    ['druga połowa', {}, 2100, 'home'],
    ['przerwa pomiędzy', { breaks: [pause(592, 598)] }, 600, 'home'],
    ['akcja już zakończona', { attacks: [attackWith({ end: noShot(595) })] }, 600, 'home'],
  ])('brak propozycji: %s', (_name, changes, seconds, team) => {
    const match = matchWith({ events: [], attacks: [attackWith({ end: null })], ...changes })
    expect(getAttackOption(match, draftAt(match, seconds, team))).toBeNull()
  })

  test('akcja bez drużyny dostaje drużynę, która strzela', () => {
    const attack = attackWith({ team: null, startPosition: null, steps: [], end: null })
    const [linked] = linkShot([attack], shotWith({ team: 'away' }), 'akcja')
    expect(linked).toMatchObject({ team: 'away', end: { kind: 'shot', shotId: 'strzal' } })
  })

  test('zmiana drużyny poprawianego strzału zrywa połączenie', () => {
    const match = matchWith()
    const draft = editEvent(match, match.events[0]!)
    expect(getLinkedAttack(match, draft)?.id).toBe('akcja')
    expect(getLinkedAttack(match, { ...draft, team: 'away' })).toBeNull()
  })

  test('po usunięciu strzału akcja kończy się bez strzału w tej samej sekundzie', () => {
    const other = attackWith({ id: 'inna', end: { kind: 'shot', shotId: 'inny' } })
    expect(releaseShot([attackWith(), other], shotWith())).toEqual([
      attackWith({ end: noShot(600) }),
      other,
    ])
  })
})

describe('opis akcji', () => {
  test.each(['right', 'left'] as const)(
    'otwarcie i zapis bez zmian niczego nie zmienia (gospodarze w %s)',
    (homeAttacks) => {
      for (const attack of [
        attackWith(),
        attackWith({ end: null, team: null, startPosition: null, steps: [], startKind: null }),
        attackWith({ team: 'away', end: { kind: 'no-shot', seconds: 599, reason: 'loss' } }),
      ]) {
        const match = matchWith({ attacks: [attack] })
        match.halves[0].homeAttacks = homeAttacks
        expect(createAttack(match, editAttack(match, attack), 'nowa')).toEqual({ value: attack })
      }
    },
  )

  test('miejsce kliknięte na ekranie zapisuje się z atakiem w prawo', () => {
    const match = matchWith({ events: [shotWith({ team: 'away' })], attacks: [] })
    const draft = pickStart(startAttackOfShot(match.events[0] as Shot), { x: 90, y: 20 })
    expect(createAttack(match, { ...draft, startText: '9:50' }, 'nowa')).toMatchObject({
      value: { id: 'nowa', team: 'away', startSeconds: 590, startPosition: { x: 10, y: 80 } },
    })
  })

  test('błędy opisu mają komunikaty', () => {
    const match = matchWith()
    const draft = editAttack(match, match.attacks[0]!)
    const errorOf = (changes: Partial<typeof draft>) => {
      const result = createAttack(match, { ...draft, ...changes }, 'nowa')
      return 'error' in result ? result.error : null
    }
    expect(errorOf({ startText: '' })).toContain('Ustaw początek')
    expect(errorOf({ startText: '10:01' })).toContain('po strzale')
    expect(errorOf({ shotId: null })).toContain('Wybierz strzał')
    expect(errorOf({ endKind: 'no-shot' })).toContain('Ustaw koniec')
    expect(errorOf({ team: null })).toContain('Wybierz drużynę')
    expect(errorOf({ team: 'away' })).toContain('druga drużyna')
  })

  test('pominięta przerwa bez końca nie blokuje poprawiania wcześniej zapisanej akcji', () => {
    const match = matchWith({ breaks: [pause(500, null)] })
    const draft = { ...editAttack(match, match.attacks[0]!), note: 'Nowa' }
    expect(createAttack(match, draft, 'nowa')).toEqual({ value: attackWith({ note: 'Nowa' }) })
  })

  test('zmiana drużyny odłącza strzał i numery, a wybór strzału ustawia drużynę', () => {
    const match = matchWith()
    const draft = setAttackTeam(match, editAttack(match, match.attacks[0]!), 'away')
    expect(draft.shotId).toBeNull()
    expect(draft.steps.map(({ playerNumber }) => playerNumber)).toEqual([null, null, null])
    expect(setAttackShot(match, draft, 'strzal')).toMatchObject({ team: 'home', shotId: 'strzal' })
  })

  test('do wyboru są najbliższe pasujące strzały, które nie kończą innej akcji', () => {
    const events = [580, 600, 610, 620, 630, 640].map((seconds) =>
      shotWith({ id: `s${seconds}`, seconds, team: seconds === 620 ? 'away' : 'home' }),
    )
    const own = attackWith({ end: null })
    const other = attackWith({ id: 'inna', end: { kind: 'shot', shotId: 's610' } })
    const match = matchWith({ events, attacks: [own, other] })
    const draft = editAttack(match, own)

    expect(getShotOptions(match, draft).map(({ id }) => id)).toEqual(['s600', 's630', 's640'])
  })
})
