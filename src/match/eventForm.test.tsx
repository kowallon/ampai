import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { FakePlayer, installFakeYouTube, removeFakeYouTube } from '../player/fakeYouTube'
import { createMatch, type Match } from './match'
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

async function showApp() {
  render(<App />, { wrapper: StrictMode })
  await screen.findByRole('region', { name: 'Zapis akcji' })
  await waitFor(() => expect(FakePlayer.last.destroyed).toBe(false))
  FakePlayer.last.ready()
  return FakePlayer.last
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

const form = () => within(screen.getByRole('region', { name: 'Zapis akcji' }))
const press = (key: string, target: HTMLElement = document.body) => fireEvent.keyDown(target, { key })
const choose = (group: string, name: string) =>
  fireEvent.click(within(form().getByRole('group', { name: group })).getByRole('button', { name }))
const clickPitch = (clientX: number, clientY: number) =>
  fireEvent.click(screen.getByRole('img', { name: /połowa/ }), { clientX, clientY })
const save = () => fireEvent.click(form().getByRole('button', { name: 'Zapisz' }))
const isOpen = () => form().queryByRole('button', { name: 'Zapisz' }) !== null
const savedEvents = async () => (await loadMatch('a'))?.events

test('S zatrzymuje film, a „Zapisz” dodaje strzał z czasem klawisza i puszcza film dalej', async () => {
  const player = await open()
  press('s')
  expect(player.state).toBe(PAUSED)

  // Moving the video while describing the event does not change its time.
  player.currentTime = 590
  choose('Wynik', 'Gol')
  choose('Asysta?', 'Bez asysty')
  choose('Kto strzela?', 'Gospodarze')
  choose('Zawodnik', '7')
  clickPitch(90, 20)
  save()

  expect(isOpen()).toBe(false)
  expect(player.state).toBe(PLAYING)
  await waitFor(async () =>
    expect(await savedEvents()).toMatchObject([
      { type: 'shot', seconds: 600, team: 'home', playerNumber: 7, result: 'goal', position: { x: 90, y: 20 } },
    ]),
  )
  expect(await savedEvents()).toMatchObject([{ assist: { kind: 'none' } }])

  cleanup()
  await showApp()
  expect(await savedEvents()).toHaveLength(1)
})

test('stały fragment dodany przyciskiem', async () => {
  await open()
  choose('Typ akcji', 'Stały fragment (F)')
  clickPitch(0, 0)
  choose('Kto wykonuje?', 'Goście')
  choose('Rodzaj', 'Rożny')
  choose('Wynik', 'Utrzymana piłka')
  save()

  await waitFor(async () =>
    expect(await savedEvents()).toMatchObject([
      { type: 'set-piece', team: 'away', kind: 'corner', result: 'kept', position: { x: 100, y: 100 } },
    ]),
  )
})

test('niepełny wpis nie zapisuje się, a komunikat skraca się w miarę uzupełniania', async () => {
  await open()
  press('t')
  expect(form().queryByRole('alert')).not.toBeInTheDocument()
  save()
  expect(form().getByRole('alert')).toHaveTextContent(
    'Brakuje: miejsce na boisku, drużyna, zawodnik, wynik.',
  )
  clickPitch(50, 50)
  choose('Kto stracił piłkę?', 'Goście')
  choose('Zawodnik', 'Nieznany')
  expect(form().getByRole('alert')).toHaveTextContent('Brakuje: wynik.')
  expect(await savedEvents()).toEqual([])
})

test('Esc i „Anuluj” porzucają wpis, a zatrzymany wcześniej film nie rusza', async () => {
  const player = await open()
  press('s')
  press('Escape')
  expect(isOpen()).toBe(false)
  expect(player.state).toBe(PLAYING)

  player.state = PAUSED
  press('s')
  fireEvent.click(form().getByRole('button', { name: 'Anuluj (Esc)' }))
  expect(isOpen()).toBe(false)
  expect(player.state).toBe(PAUSED)
  expect(await savedEvents()).toEqual([])
})

test('inny klawisz zmienia typ, a czas i miejsce zostają', async () => {
  const player = await open()
  press('s')
  clickPitch(30, 40)
  player.currentTime = 700
  press('T')
  expect(form().getByRole('status')).toHaveTextContent('Groźna strata, 10:00')
  choose('Kto stracił piłkę?', 'Gospodarze')
  choose('Zawodnik', 'Nieznany')
  choose('Wynik', 'Bez skutku')
  save()

  await waitFor(async () =>
    expect(await savedEvents()).toMatchObject([
      { type: 'dangerous-loss', seconds: 600, position: { x: 30, y: 40 } },
    ]),
  )
})

test('poza połową i w przerwie jest komunikat od razu po klawiszu, a film gra dalej', async () => {
  const player = await open({
    breaks: [{ id: 'p', startSeconds: 700, endSeconds: 760, reason: null }],
  })
  player.currentTime = 1600
  press('s')
  expect(form().getByRole('alert')).toHaveTextContent('nie trwa żadna połowa')
  player.currentTime = 730
  press('f')
  expect(form().getByRole('alert')).toHaveTextContent('przerwa od 11:40 do 12:40')
  expect(isOpen()).toBe(false)
  expect(player.state).toBe(PLAYING)

  player.currentTime = 760
  press('s')
  expect(form().queryByRole('alert')).not.toBeInTheDocument()
  expect(isOpen()).toBe(true)
})

test('klawisze nie działają podczas pisania ani z Ctrl', async () => {
  await open()
  press('s', screen.getByLabelText('Rozgrywki'))
  fireEvent.keyDown(document.body, { key: 'f', ctrlKey: true })

  expect(isOpen()).toBe(false)
})

test('na pełnym ekranie klawisze akcji i przerwy nie działają, a spacja tak', async () => {
  const player = await open()
  Object.defineProperty(document, 'fullscreenElement', {
    value: document.body,
    configurable: true,
  })
  try {
    press('s')
    press('p')
    expect(isOpen()).toBe(false)
    expect(screen.queryByText(/trwa przerwa/i)).not.toBeInTheDocument()
    expect(player.state).toBe(PLAYING)
    press(' ')
    expect(player.state).toBe(PAUSED)
  } finally {
    Reflect.deleteProperty(document, 'fullscreenElement')
  }
})

test('boisko zostaje w połowie akcji, choć film jest już w drugiej', async () => {
  const player = await open()
  press('s')
  player.currentTime = 2100
  await screen.findByText('2. połowa, minuta 21')

  expect(screen.getByRole('img', { name: /^1\. połowa/ })).toBeInTheDocument()
  press('Escape')
  expect(screen.getByRole('img', { name: /^2\. połowa/ })).toBeInTheDocument()
})

test('poprawienie kierunku w formularzu przelicza zapisane miejsce', async () => {
  await open()
  press('s')
  clickPitch(90, 20)
  choose('Kto strzela?', 'Gospodarze')
  choose('Zawodnik', 'Nieznany')
  choose('Wynik', 'Niecelny')
  save()
  const half = within(screen.getByRole('group', { name: '1. połowa' }))
  fireEvent.click(half.getByRole('button', { name: '← W lewo' }))

  await waitFor(async () =>
    expect(await savedEvents()).toMatchObject([{ position: { x: 10, y: 80 } }]),
  )
})

test('gol z asystą: drugie kliknięcie zaznacza podanie, a miejsce strzału można jeszcze poprawić', async () => {
  const match = createMatch('a', '2026-12-28')
  match.teams.home.players = [
    { number: 7, position: null },
    { number: 10, position: null },
  ]
  await open({ teams: match.teams })
  press('s')
  expect(form().queryByRole('group', { name: 'Asysta?' })).not.toBeInTheDocument()
  clickPitch(90, 20)
  choose('Kto strzela?', 'Gospodarze')
  choose('Zawodnik', '7')
  choose('Wynik', 'Gol')
  save()
  expect(form().getByRole('alert')).toHaveTextContent('Brakuje: asysta.')

  choose('Asysta?', 'Tak')
  expect(form().getByRole('alert')).toHaveTextContent('Brakuje: podający, miejsce podania.')
  expect(form().getByRole('status')).toHaveTextContent('Kliknij na boisku miejsce podania.')
  // The scorer cannot assist themselves.
  const passers = within(form().getByRole('group', { name: 'Podający' })).getAllByRole('button')
  expect(passers.map(({ textContent }) => textContent)).toEqual(['10', 'Nieznany'])
  choose('Podający', '10')
  clickPitch(60, 70)
  choose('Kliknięcie w boisko zaznacza', 'Miejsce strzału (żółte)')
  clickPitch(88, 25)
  save()

  await waitFor(async () =>
    expect(await savedEvents()).toMatchObject([
      {
        playerNumber: 7,
        position: { x: 88, y: 25 },
        assist: { kind: 'pass', playerNumber: 10, position: { x: 60, y: 70 } },
      },
    ]),
  )
})

test('samobój nie pyta o zawodnika ani asystę i zapisuje się bez strzelca', async () => {
  await open()
  press('s')
  choose('Kto strzela?', 'Goście')
  choose('Wynik', 'Samobój rywala')
  expect(form().getByRole('group', { name: 'Dla kogo gol?' })).toBeInTheDocument()
  expect(form().queryByRole('group', { name: /Zawodnik/ })).not.toBeInTheDocument()
  expect(form().queryByRole('group', { name: 'Asysta?' })).not.toBeInTheDocument()
  clickPitch(95, 50)
  save()

  expect(isOpen()).toBe(false)
  await waitFor(async () =>
    expect(await savedEvents()).toMatchObject([
      { team: 'away', result: 'own-goal', playerNumber: null, assist: null },
    ]),
  )
})

test('samobój poprawiony na gola wymaga strzelca i asysty', async () => {
  await open()
  press('s')
  choose('Kto strzela?', 'Gospodarze')
  choose('Wynik', 'Samobój rywala')
  clickPitch(95, 50)
  save()
  fireEvent.click(await screen.findByRole('button', { name: /^Popraw/ }))
  choose('Wynik', 'Gol')
  save()

  expect(form().getByRole('alert')).toHaveTextContent('Brakuje: zawodnik, asysta.')
})

const HAND = 'Ręka bramkarza, jego lewa lub prawa (nieobowiązkowe)'
const goalDrawing = () => form().queryByRole('img', { name: /^Bramka/ })
const pitchLines = () => document.querySelectorAll('.pitch-shot-line')

test('cel i ręka bramkarza zapisują się, a linia jest na boisku także po wyborze z listy', async () => {
  await open()
  press('s')
  expect(goalDrawing()).not.toBeInTheDocument()
  clickPitch(90, 20)
  choose('Kto strzela?', 'Gospodarze')
  choose('Zawodnik', '7')
  choose('Wynik', 'Obroniony')
  expect(pitchLines()).toHaveLength(0)
  // The drawing is 100 pixels wide for 220% of the goal, so its middle is the middle of the goal.
  fireEvent.click(goalDrawing()!, { clientX: 50, clientY: 80 })
  expect(goalDrawing()).toHaveAccessibleName(/cel zaznaczony, nisko/)
  expect(goalDrawing()!.querySelector('.goal-ball')).toHaveAttribute('cx', '50')
  choose(HAND, 'Prawa')
  expect(pitchLines()).toHaveLength(1)
  save()

  await waitFor(async () =>
    expect(await savedEvents()).toMatchObject([{ aim: 50, aimHeight: 14, goalkeeperHand: 'right' }]),
  )
  expect(pitchLines()).toHaveLength(0)
  fireEvent.click(screen.getByRole('button', { name: /^10:00 · Strzał/ }))
  expect(pitchLines()).toHaveLength(1)
})

test('cel można usunąć, a zablokowany strzał o niego nie pyta', async () => {
  await open()
  press('s')
  choose('Wynik', 'Niecelny')
  fireEvent.click(goalDrawing()!, { clientX: 0 })
  expect(goalDrawing()).toHaveAccessibleName(/cel zaznaczony/)
  fireEvent.click(form().getByRole('button', { name: 'Usuń cel strzału' }))
  expect(goalDrawing()).toHaveAccessibleName(/cel niezaznaczony/)

  choose('Wynik', 'Zablokowany')
  expect(goalDrawing()).not.toBeInTheDocument()
  expect(form().queryByRole('group', { name: HAND })).not.toBeInTheDocument()
})

test('próba zapisu zaznacza na czerwono tylko puste pola wymagane', async () => {
  await open()
  press('s')
  const isMarked = (group: string) =>
    form().getByRole('group', { name: group }).closest('.choices-missing') !== null
  const isPitchMarked = () =>
    screen.getByRole('img', { name: /połowa/ }).classList.contains('pitch-missing')
  choose('Wynik', 'Obroniony')
  expect(isMarked('Kto strzela?')).toBe(false)
  expect(isPitchMarked()).toBe(false)

  save()
  expect(isMarked('Kto strzela?')).toBe(true)
  expect(isMarked('Wynik')).toBe(false)
  expect(isMarked(HAND)).toBe(false)
  expect(isPitchMarked()).toBe(true)

  choose('Kto strzela?', 'Gospodarze')
  clickPitch(90, 20)
  expect(isMarked('Kto strzela?')).toBe(false)
  expect(isMarked('Zawodnik')).toBe(true)
  expect(isPitchMarked()).toBe(false)

  // The next event starts without old marks.
  press('Escape')
  press('s')
  expect(isMarked('Kto strzela?')).toBe(false)
})
