import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { FakePlayer, installFakeYouTube, removeFakeYouTube } from '../player/fakeYouTube'
import { findMissingAttackParts, startAttackOfShot } from './attackDraft'
import { createMatch, type Attack, type Match, type Shot } from './match'
import { loadMatch, saveMatch } from './matchStore'

const PLAYING = 1
const PAUSED = 2

beforeEach(() => {
  history.replaceState(null, '', '/#mecz=a')
  installFakeYouTube()
  // The pitch is drawn as 100 × 100 pixels, so pixels are percent.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100))
})

afterEach(() => {
  vi.restoreAllMocks()
  removeFakeYouTube()
})

const shot: Shot = {
  id: 'strzal',
  type: 'shot',
  seconds: 600,
  team: 'home',
  playerNumber: 7,
  position: { x: 90, y: 20 },
  note: '',
  source: 'human',
  approved: true,
  highlighted: false,
  result: 'saved',
  setPieceId: null,
  assist: null,
  aim: null,
  aimHeight: null,
  goalkeeperHand: null,
}
const attack: Attack = {
  id: 'akcja',
  startSeconds: 590,
  end: { kind: 'shot', shotId: 'strzal' },
  team: 'home',
  startKind: 'recovery',
  startPosition: { x: 30, y: 40 },
  attackType: 'counter',
  steps: [{ kind: 'ground-pass', to: { x: 60, y: 30 }, playerNumber: 7 }],
  note: 'Szybki odbiór',
  source: 'human',
  approved: true,
}
const noShot = { kind: 'no-shot', seconds: 600, reason: null }

async function showApp() {
  render(<App />, { wrapper: StrictMode })
  await screen.findByRole('region', { name: 'Kluczowa akcja' })
  await waitFor(() => expect(FakePlayer.last.destroyed).toBe(false))
  const player = FakePlayer.last
  player.ready()
  return player
}

/** The video plays at 10:00 of the recording, in the first half. */
async function open(changes: Partial<Match> = {}) {
  const match = createMatch('a', '2026-12-28')
  match.video = { videoId: 'abc_DEF-123', startSeconds: 0 }
  Object.assign(match.halves[0], { startSeconds: 275, endSeconds: 1490 })
  Object.assign(match.halves[1], { startSeconds: 2063, endSeconds: 3280 })
  match.teams.home.players = [{ number: 7, position: null }]
  await saveMatch({ ...match, ...changes })
  const player = await showApp()
  player.currentTime = 600.4
  player.state = PLAYING
  return player
}

const region = (name: string | RegExp) => within(screen.getByRole('region', { name }))
const attackForm = () => region('Kluczowa akcja')
const eventForm = () => region('Zapis akcji')
const attackList = () => region(/^Kluczowe akcje/)
const eventList = () => region(/^Zapisane akcje/)
const press = (key: string, target: HTMLElement = document.body) => fireEvent.keyDown(target, { key })
const click = (inside: ReturnType<typeof within>, name: string | RegExp) =>
  fireEvent.click(inside.getByRole('button', { name }))
const choose = (inside: ReturnType<typeof within>, group: string | RegExp, name: string) =>
  click(within(inside.getByRole('group', { name: group })), name)
const clickPitch = (clientX: number, clientY: number) =>
  fireEvent.click(screen.getByRole('img', { name: /połowa/ }), { clientX, clientY })
const saved = async () => (await loadMatch('a'))!
const expectAttacks = (attacks: unknown[]) =>
  waitFor(async () => expect((await saved()).attacks).toMatchObject(attacks))

test('A zaczyna akcję bez zatrzymania filmu, akcja zostaje po odświeżeniu, a drugie A ją kończy', async () => {
  const player = await open()
  press('a')
  expect(player.state).toBe(PLAYING)
  expect(attackForm().getByRole('status')).toHaveTextContent('Trwa kluczowa akcja od 10:00')
  await expectAttacks([{ startSeconds: 600, end: null, team: null }])

  cleanup()
  const next = await showApp()
  expect(attackForm().getByRole('status')).toHaveTextContent('Trwa kluczowa akcja od 10:00')
  next.currentTime = 612.9
  press('A')
  await expectAttacks([{ startSeconds: 600, end: { ...noShot, seconds: 612 } }])
  expect(attackList().getByRole('listitem')).toHaveTextContent(
    'Niedokończona. Brakuje: drużyna, rodzaj początku, miejsce początku.',
  )
})

test('A nie działa podczas pisania, na pełnym ekranie ani przy otwartym zdarzeniu', async () => {
  await open()
  press('a', screen.getByLabelText('Rozgrywki'))
  Object.defineProperty(document, 'fullscreenElement', { value: document.body, configurable: true })
  press('a')
  Reflect.deleteProperty(document, 'fullscreenElement')
  press('s')
  press('a')
  expect(attackForm().getByRole('button', { name: 'Początek akcji (A)' })).toBeDisabled()
  expect((await saved()).attacks).toEqual([])
})

test('poza grą akcja się nie zaczyna i widać dlaczego', async () => {
  const player = await open()
  player.currentTime = 1600
  press('a')
  expect(attackForm().getByRole('alert')).toHaveTextContent('nie trwa żadna połowa')
  expect((await saved()).attacks).toEqual([])
})

test('pomyłkowo zaczętą akcję można porzucić po potwierdzeniu', async () => {
  await open({ attacks: [{ ...attack, end: null }], events: [] })
  click(attackForm(), 'Porzuć akcję')
  expect((await saved()).attacks).toHaveLength(1)
  click(attackForm(), 'Tak, porzuć')
  await expectAttacks([])
  await waitFor(async () => expect((await saved()).attacks).toHaveLength(0))
})

async function addShot(team: string, link: boolean) {
  press('s')
  choose(eventForm(), 'Kto strzela?', team)
  if (link) choose(eventForm(), /kończy kluczową akcję od 9:50/, 'Tak')
  choose(eventForm(), 'Zawodnik', 'Nieznany')
  choose(eventForm(), 'Wynik', 'Niecelny')
  clickPitch(90, 50)
  click(eventForm(), 'Zapisz')
  await waitFor(async () => expect((await saved()).events).toHaveLength(1))
}

const running: Attack = { ...attack, end: null, team: null, startPosition: null, steps: [] }

test('potwierdzone połączenie kończy akcję strzałem, a Z zostawia ją bez strzału', async () => {
  await open({ attacks: [running] })
  await addShot('Goście', true)
  const [event] = (await saved()).events
  await expectAttacks([{ team: 'away', end: { kind: 'shot', shotId: event!.id } }])

  press('z')
  expect(eventForm().getByRole('status')).toHaveTextContent('zostanie z efektem „bez strzału”')
  await expectAttacks([{ team: 'away', end: noShot }])
  expect((await saved()).events).toEqual([])
})

test('bez potwierdzenia akcja trwa dalej, a strzał jest zapisany osobno', async () => {
  await open({ attacks: [running] })
  await addShot('Gospodarze', false)
  expect((await saved()).attacks).toEqual([running])
})

test('strzał drugiej drużyny nie dostaje propozycji', async () => {
  await open({ attacks: [{ ...attack, end: null }] })
  press('s')
  choose(eventForm(), 'Kto strzela?', 'Gospodarze')
  expect(eventForm().getByRole('group', { name: /kluczową akcję/ })).toBeInTheDocument()
  choose(eventForm(), 'Kto strzela?', 'Goście')
  expect(eventForm().queryByRole('group', { name: /kluczową akcję/ })).not.toBeInTheDocument()
})

test('usunięcie strzału uprzedza o akcji i zostawia ją bez strzału', async () => {
  await open({ events: [shot], attacks: [attack] })
  click(eventList(), /^Usuń/)
  expect(eventList().getByRole('group', { name: 'Potwierdzenie usunięcia' })).toHaveTextContent(
    'Kluczowa akcja od 9:50 zostanie z efektem „bez strzału”',
  )
  click(eventList(), 'Tak, usuń')
  await expectAttacks([{ ...attack, end: noShot }])
})

test('zmiana wyniku strzału zmienia efekt akcji, a zmiana drużyny ostrzega i zrywa połączenie', async () => {
  await open({ events: [shot], attacks: [attack] })
  expect(attackList().getByRole('listitem')).toHaveTextContent('Strzał: Obroniony')
  click(eventList(), /^Popraw/)
  choose(eventForm(), 'Wynik', 'Niecelny')
  click(eventForm(), 'Zapisz')
  expect(attackList().getByRole('listitem')).toHaveTextContent('Strzał: Niecelny')
  await expectAttacks([attack])

  click(eventList(), /^Popraw/)
  choose(eventForm(), 'Kto strzela?', 'Goście')
  choose(eventForm(), 'Zawodnik', 'Nieznany')
  expect(eventForm().getByRole('note')).toHaveTextContent('nie będzie już kończył akcji')
  click(eventForm(), 'Zapisz')
  await expectAttacks([{ ...attack, end: noShot }])
})

test('„Dodaj przebieg akcji” dopisuje początek do zapisanego strzału', async () => {
  const player = await open({ events: [shot] })
  player.currentTime = 1000
  click(eventList(), /^Dodaj przebieg akcji/)
  expect(player.state).toBe(PAUSED)
  expect(player.seeks).toEqual([600])
  // The pitch belongs to the attack now.
  expect(screen.queryByRole('region', { name: 'Zapis akcji' })).not.toBeInTheDocument()

  click(attackForm(), 'Zapisz akcję')
  expect(attackForm().getByRole('alert')).toHaveTextContent('Ustaw początek kluczowej akcji')
  player.currentTime = 585
  click(attackForm(), 'Ustaw początek')
  choose(attackForm(), 'Od czego się zaczęło?', 'Odbiór')
  clickPitch(40, 60)
  click(attackForm(), 'Zapisz akcję')

  await expectAttacks([
    {
      startSeconds: 585,
      team: 'home',
      startKind: 'recovery',
      startPosition: { x: 40, y: 60 },
      end: { kind: 'shot', shotId: 'strzal' },
    },
  ])
  expect(player.state).toBe(PLAYING)
  expect(attackList().getByRole('listitem')).not.toHaveTextContent('Niedokończona')
  expect(eventList().queryByRole('button', { name: /^Dodaj przebieg/ })).not.toBeInTheDocument()
})

test('poprawianie nie gubi danych, a S i Z nie działają przy otwartym opisie', async () => {
  await open({ events: [shot], attacks: [attack] })
  click(attackList(), /^Popraw/)
  press('s')
  press('z')
  fireEvent.change(attackForm().getByLabelText('Notatka do akcji'), { target: { value: 'Nowa' } })
  click(attackForm(), 'Zapisz akcję')
  await waitFor(async () => expect((await saved()).attacks).toEqual([{ ...attack, note: 'Nowa' }]))
  expect((await saved()).events).toEqual([shot])
})

test('Esc porzuca opis, a akcja zostaje jak była', async () => {
  await open({ events: [shot], attacks: [attack] })
  click(attackList(), /^Popraw/)
  choose(attackForm(), 'Rodzaj ataku (nieobowiązkowy)', 'Inny')
  press('Escape')
  expect(attackForm().queryByRole('button', { name: 'Zapisz akcję' })).not.toBeInTheDocument()
  expect((await saved()).attacks).toEqual([attack])
})

test('kliknięcie na liście przewija film do początku, a usunięcie wymaga potwierdzenia', async () => {
  const player = await open({ events: [shot], attacks: [attack] })
  click(attackList(), /^9:50/)
  expect(player.seeks).toEqual([590])
  expect(screen.getByRole('img', { name: /połowa/ }).querySelector('.pitch-marker')).not.toBeNull()

  click(attackList(), /^Usuń/)
  expect((await saved()).attacks).toHaveLength(1)
  click(attackList(), 'Tak, usuń')
  await waitFor(async () => expect((await saved()).attacks).toEqual([]))
  expect((await saved()).events).toEqual([shot])
})

const goal: Shot = { ...shot, result: 'goal', assist: { kind: 'none' } }

test('przebieg rysuje się kliknięciami, a Z i lista akcji nie gubią rysunku', async () => {
  await open({ events: [shot], attacks: [{ ...attack, steps: [] }] })
  click(attackList(), /^Popraw/)
  clickPitch(50, 20)
  choose(attackForm(), /^Zawodnik przy kroku: 1\. Podanie po ziemi/, '7')
  choose(attackForm(), 'Kliknięcie w boisko dodaje', 'Podanie górą')
  clickPitch(70, 60)
  press('z')
  expect(attackList().getByRole('button', { name: /^9:50/ })).toBeDisabled()
  expect(eventList().getByRole('button', { name: /^10:00/ })).toBeDisabled()
  clickPitch(5, 5)
  click(attackForm(), 'Cofnij krok')

  const steps = within(attackForm().getByRole('list', { name: 'Kroki akcji' }))
  expect(steps.getAllByRole('listitem').map((item) => item.querySelector('span')?.textContent)).toEqual([
    '1. Podanie po ziemi, nr 7',
    '2. Podanie górą',
  ])
  click(steps, /^Popraw krok: 1/)
  expect(attackForm().getByRole('button', { name: 'Cofnij krok' })).toBeDisabled()
  clickPitch(40, 10)
  click(attackForm(), 'Zakończ poprawianie kroku')
  click(attackForm(), 'Zapisz akcję')
  await expectAttacks([
    {
      startPosition: { x: 30, y: 40 },
      steps: [
        { kind: 'ground-pass', to: { x: 40, y: 10 }, playerNumber: 7 },
        { kind: 'high-pass', to: { x: 70, y: 60 }, playerNumber: null },
      ],
    },
  ])
  expect((await saved()).events).toEqual([shot])
})

test('ostatnie podanie akcji jest podpowiedzią asysty, którą trener potwierdza przy golu', async () => {
  await open({
    events: [{ ...goal, playerNumber: null }],
    attacks: [attack],
  })
  expect(attackList().getByRole('listitem')).toHaveTextContent('różni się od ostatniego podania na rysunku (nr 7)')
  expect((await saved()).events).toMatchObject([{ assist: { kind: 'none' } }])

  click(eventList(), /^Popraw/)
  click(eventForm(), 'Zapisz je jako asystę')
  click(eventForm(), 'Zapisz')
  await waitFor(async () =>
    expect((await saved()).events).toMatchObject([
      { assist: { kind: 'pass', playerNumber: 7, position: { x: 30, y: 40 } } },
    ]),
  )
  expect(attackList().getByRole('listitem')).not.toHaveTextContent('różni się')
})

test('opis przy kroku nadąża za poprawkami, a kliknięcie w narysowany krok zaznacza miejsce', async () => {
  await open({ events: [shot], attacks: [{ ...attack, steps: [] }] })
  const drawing = screen.getByRole('img', { name: /połowa/ })
  const titles = () =>
    [...drawing.querySelectorAll('[data-kind] > title')].map((title) => title.textContent)
  click(attackList(), /^Popraw/)
  clickPitch(50, 20)
  expect(titles()).toEqual(['1. Podanie po ziemi, zawodnik nieuzupełniony'])
  choose(attackForm(), /^Zawodnik przy kroku/, '7')
  fireEvent.click(drawing.querySelector('.attack-target')!, { clientX: 45, clientY: 25 })
  expect(titles()).toEqual([
    '1. Podanie po ziemi, nr 7',
    '2. Podanie po ziemi, zawodnik nieuzupełniony',
  ])
  click(attackForm(), /^Usuń krok: 1/)
  expect(titles()).toEqual(['1. Podanie po ziemi, zawodnik nieuzupełniony'])
})

test('puste pole czasu i strzału jest oznaczane dopiero po próbie zapisu', () => {
  const draft = { ...startAttackOfShot({ id: 's', team: 'home' } as Shot), shotId: null }
  expect(findMissingAttackParts(draft)).toEqual(['start', 'shot'])
  expect(findMissingAttackParts({ ...draft, endKind: 'no-shot' })).toEqual(['start', 'end'])
  expect(
    findMissingAttackParts({ ...draft, startText: '1:00', endKind: 'running', team: null }),
  ).toEqual([])
  expect(
    findMissingAttackParts({
      ...draft,
      startText: '1:00',
      endKind: 'running',
      team: null,
      startPosition: { x: 1, y: 1 },
    }),
  ).toEqual(['team'])
})
