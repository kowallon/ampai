import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { FakePlayer, installFakeYouTube, removeFakeYouTube } from '../player/fakeYouTube'
import { createMatch, type Match, type MatchEvent } from './match'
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

const base = { note: '', source: 'human', approved: true, highlighted: false } as const
const shot: MatchEvent = {
  ...base,
  id: 'strzal',
  type: 'shot',
  seconds: 600,
  team: 'home',
  playerNumber: 7,
  position: { x: 90, y: 20 },
  result: 'saved',
  setPieceId: null,
  assist: null,
  aim: null,
  aimHeight: null,
  goalkeeperHand: null,
}
const corner: MatchEvent = {
  ...base,
  id: 'rozny',
  type: 'set-piece',
  seconds: 2100,
  team: 'home',
  position: { x: 100, y: 0 },
  kind: 'corner',
  result: 'kept',
}

/** Two events saved in the opposite order than on the recording. */
async function open(changes: Partial<Match> = {}) {
  const match = createMatch('a', '2026-12-28')
  match.video = { videoId: 'abc_DEF-123', startSeconds: 0 }
  Object.assign(match.halves[0], { startSeconds: 275, endSeconds: 1490 })
  Object.assign(match.halves[1], { startSeconds: 2063, endSeconds: 3280 })
  match.teams.home.players = [{ number: 7, position: null }]
  match.events = [corner, shot]
  await saveMatch({ ...match, ...changes })
  render(<App />, { wrapper: StrictMode })
  await screen.findByRole('region', { name: /^Zapisane akcje/ })
}

async function openWithPlayer(changes: Partial<Match> = {}) {
  await open(changes)
  await waitFor(() => expect(FakePlayer.last.destroyed).toBe(false))
  const player = FakePlayer.last
  player.ready()
  player.currentTime = 1000
  player.state = PLAYING
  return player
}

const list = () => within(screen.getByRole('region', { name: /^Zapisane akcje/ }))
const form = () => within(screen.getByRole('region', { name: 'Zapis akcji' }))
const rows = () => list().queryAllByRole('listitem').map((row) => row.textContent)
const clickInList = (name: RegExp | string) => fireEvent.click(list().getByRole('button', { name }))
const clickInForm = (name: string) => fireEvent.click(form().getByRole('button', { name }))
const press = (key: string) => fireEvent.keyDown(document.body, { key })
const choose = (group: string, name: string) =>
  fireEvent.click(within(form().getByRole('group', { name: group })).getByRole('button', { name }))
const type = (label: string, value: string) =>
  fireEvent.change(form().getByLabelText(label), { target: { value } })
const marker = () => {
  const circle = screen.getByRole('img', { name: /połowa/ }).querySelector('.pitch-marker')
  return circle && [Number(circle.getAttribute('cx')), Number(circle.getAttribute('cy'))]
}
const expectSaved = (events: unknown[]) =>
  waitFor(async () => expect((await loadMatch('a'))?.events).toEqual(events))

function addLoss() {
  press('t')
  fireEvent.click(screen.getByRole('img', { name: /połowa/ }), { clientX: 50, clientY: 50 })
  choose('Kto stracił piłkę?', 'Goście')
  choose('Zawodnik', 'Nieznany')
  choose('Wynik', 'Bez skutku')
  clickInForm('Zapisz')
}

test('lista jest w kolejności nagrania i pokazuje minutę meczu', async () => {
  await open()

  expect(rows()).toEqual([
    expect.stringContaining('10:00 · Strzał · Gospodarze · nr 7 · Obroniony (1. połowa, minuta 6)'),
    expect.stringContaining('35:00 · Stały fragment · Gospodarze · Rożny · Utrzymana piłka (2. połowa, minuta 21)'),
  ])
})

test('kliknięcie akcji przewija film i pokazuje miejsce tak, jak było widać w tej połowie', async () => {
  const player = await openWithPlayer()
  clickInList(/^10:00/)
  expect(player.seeks).toEqual([600])
  expect(marker()).toEqual([54, 8])

  // The home team attacks left in the second half, so its right corner is on the left.
  clickInList(/^35:00/)
  expect(player.seeks).toEqual([600, 2100])
  expect(screen.getByRole('img', { name: /^2\. połowa/ })).toBeInTheDocument()
  expect(marker()).toEqual([0, 40])
  expect(player.state).toBe(PLAYING)
})

test('edycja zmienia wybrane pola, a reszta zostaje', async () => {
  const player = await openWithPlayer()
  clickInList(/^Popraw: 10:00/)
  expect(player.state).toBe(PAUSED)
  choose('Wynik', 'Gol')
  choose('Asysta?', 'Bez asysty')
  type('Czas na nagraniu', '10:05')
  type('Notatka', ' Po rykoszecie ')
  clickInForm('Zapisz')

  expect(player.state).toBe(PLAYING)
  expect(form().getByRole('status')).toHaveTextContent('Poprawiono: 10:05')
  expect(list().getByText('Po rykoszecie')).toBeInTheDocument()
  await expectSaved([
    corner,
    { ...shot, seconds: 605, result: 'goal', assist: { kind: 'none' }, note: 'Po rykoszecie' },
  ])
})

test('czas można wziąć z filmu, a błędny nie zapisuje się', async () => {
  const player = await openWithPlayer()
  clickInList(/^Popraw: 10:00/)
  type('Czas na nagraniu', '10:')
  clickInForm('Zapisz')
  expect(form().getByText(/Popraw czas akcji/)).toBeInTheDocument()

  player.currentTime = 610.7
  clickInForm('Ustaw czas z filmu')
  clickInForm('Zapisz')
  await expectSaved([corner, { ...shot, seconds: 610 }])
})

test('anulowanie edycji zostawia akcję bez zmian', async () => {
  await openWithPlayer()
  clickInList(/^Popraw: 10:00/)
  choose('Wynik', 'Gol')
  type('Notatka', 'coś')
  press('Escape')

  expect(rows()[0]).toContain('Obroniony')
  await expectSaved([corner, shot])
})

test('podczas wpisywania lista i Z nie działają, więc nic nie przepada', async () => {
  await openWithPlayer()
  addLoss()
  clickInList(/^Popraw: 10:00/)
  for (const button of list().getAllByRole('button')) expect(button).toBeDisabled()
  press('z')

  expect(rows()).toHaveLength(3)
  expect(form().getByRole('button', { name: 'Zapisz' })).toBeInTheDocument()
})

test('Z usuwa tylko ostatnio dodaną akcję i mówi którą, a drugie naciśnięcie nic nie usuwa', async () => {
  await openWithPlayer()
  addLoss()
  expect(rows()).toHaveLength(3)

  press('z')
  expect(form().getByRole('status')).toHaveTextContent(
    'Cofnięto dodanie: 16:40 · Groźna strata · Goście',
  )
  await expectSaved([corner, shot])

  press('z')
  expect(form().getByRole('status')).toHaveTextContent('Nie ma czego cofnąć')
  await expectSaved([corner, shot])
})

test('Z trafia w dodaną akcję także po edycji innej', async () => {
  await openWithPlayer()
  addLoss()
  clickInList(/^Popraw: 10:00/)
  choose('Wynik', 'Gol')
  choose('Asysta?', 'Bez asysty')
  clickInForm('Zapisz')
  clickInForm('Cofnij dodanie (Z)')

  await expectSaved([corner, { ...shot, result: 'goal', assist: { kind: 'none' } }])
})

test('Z po usunięciu dodanej akcji z listy nie usuwa innej', async () => {
  await openWithPlayer()
  addLoss()
  clickInList(/^Usuń: 16:40/)
  clickInList('Tak, usuń')
  press('z')

  await expectSaved([corner, shot])
})

test('Z nie cofa akcji sprzed odświeżenia strony', async () => {
  await openWithPlayer()
  addLoss()
  await waitFor(async () => expect((await loadMatch('a'))?.events).toHaveLength(3))
  cleanup()
  render(<App />)
  await screen.findByRole('region', { name: /^Zapisane akcje/ })
  press('z')

  expect(rows()).toHaveLength(3)
})

test('usunięcie z listy wymaga potwierdzenia', async () => {
  await openWithPlayer()
  clickInList(/^Usuń: 10:00/)
  clickInList('Anuluj')
  expect(rows()).toHaveLength(2)

  clickInList(/^Usuń: 10:00/)
  clickInList('Tak, usuń')
  expect(rows()).toHaveLength(1)
  await expectSaved([corner])
})

test('usunięcie numeru z listy zawodników nie zmienia zapisanej akcji ani jej edycji', async () => {
  await openWithPlayer({ teams: createMatch('a', '2026-12-28').teams })
  expect(rows()[0]).toContain('nr 7')
  clickInList(/^Popraw: 10:00/)
  type('Notatka', 'x')
  clickInForm('Zapisz')

  await expectSaved([corner, { ...shot, note: 'x' }])
})

test('gdy film zniknął z YouTube, akcje można oglądać na boisku i poprawiać', async () => {
  await open()
  await waitFor(() => expect(FakePlayer.last.destroyed).toBe(false))
  FakePlayer.last.fail(100)
  clickInList(/^35:00/)
  expect(marker()).toEqual([0, 40])

  clickInList(/^Popraw: 35:00/)
  choose('Rodzaj', 'Wolny')
  clickInForm('Zapisz')
  await expectSaved([{ ...corner, kind: 'free-kick' }, shot])
})

test('po usunięciu linku lista akcji zostaje', async () => {
  await open({ video: null })

  expect(rows()).toHaveLength(2)
})

test('kliknięcie w pole notatki pozwala w nim pisać', async () => {
  await openWithPlayer()
  clickInList(/^Popraw: 10:00/)
  const note = form().getByLabelText('Notatka')
  note.focus()
  fireEvent.click(note, { detail: 1 })

  expect(note).toHaveFocus()
})

/** Fills in a home shot from the current time of the video, without saving it. */
function startShot() {
  press('s')
  fireEvent.click(screen.getByRole('img', { name: /połowa/ }), { clientX: 50, clientY: 50 })
  choose('Kto strzela?', 'Gospodarze')
  choose('Zawodnik', 'Nieznany')
  choose('Wynik', 'Gol')
  choose('Asysta?', 'Bez asysty')
}
const linkQuestion = () => form().queryByRole('group', { name: /^Czy / })
const answer = (name: string) =>
  fireEvent.click(within(linkQuestion()!).getByRole('button', { name }))

test('potwierdzone połączenie widać na liście, a Z przywraca poprzedni stan', async () => {
  const player = await openWithPlayer()
  player.currentTime = 2108
  startShot()
  expect(linkQuestion()).toHaveAccessibleName(/35:00 · Stały fragment.*wynik tamtej akcji na „Strzał”/)
  answer('Tak')
  clickInForm('Zapisz')

  expect(rows()[1]).toContain('Rożny · Strzał')
  expect(rows()[2]).toContain('Gol · po stałym fragmencie')
  await waitFor(async () =>
    expect((await loadMatch('a'))?.events[2]).toMatchObject({ setPieceId: 'rozny' }),
  )
  press('z')
  await expectSaved([corner, shot])
})

test('w stałym fragmencie „Tak” ustawia wynik, a inny wynik cofa połączenie', async () => {
  await openWithPlayer({ events: [corner, { ...shot, seconds: 2105 }] })
  clickInList(/^Popraw: 35:00/)
  answer('Tak')
  const result = within(form().getByRole('group', { name: 'Wynik' }))
  expect(result.getByRole('button', { name: 'Strzał' })).toHaveAttribute('aria-pressed', 'true')

  choose('Wynik', 'Strata')
  expect(within(linkQuestion()!).getByRole('button', { name: 'Nie' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  clickInForm('Zapisz')
  await expectSaved([
    { ...corner, result: 'lost' },
    { ...shot, seconds: 2105 },
  ])
})

test('ostrzeżenie o podobnej akcji nie blokuje zapisu', async () => {
  const player = await openWithPlayer()
  player.currentTime = 625
  startShot()
  expect(form().getByRole('note')).toHaveTextContent('Podobna akcja jest już zapisana: 10:00 · Strzał')
  clickInForm('Zapisz')

  expect(rows()).toHaveLength(3)
  expect(form().queryByRole('note')).not.toBeInTheDocument()
})

const goal: MatchEvent = {
  ...shot,
  result: 'goal',
  assist: { kind: 'pass', playerNumber: 10, position: { x: 70, y: 80 } },
}
const assistMarker = () => {
  const drawing = screen.getByRole('img', { name: /połowa/ })
  const circle = drawing.querySelector('.pitch-assist')
  return circle && [Number(circle.getAttribute('cx')), Number(circle.getAttribute('cy'))]
}

test('kliknięcie gola pokazuje miejsce podania i strzałkę, także po zmianie stron', async () => {
  await openWithPlayer({ events: [goal, { ...goal, id: 'drugi', seconds: 2100 }, corner] })
  clickInList(/^10:00.*asysta: nr 10/)
  expect(assistMarker()).toEqual([42, 32])
  expect(document.querySelector('.pitch-arrow')).toBeInTheDocument()

  // The home team attacks left in the second half, so both places turn.
  clickInList(/^35:00 · Strzał/)
  expect(marker()).toEqual([6, 32])
  expect(assistMarker()).toEqual([18, 8])

  clickInList(/^35:00 · Stały/)
  expect(assistMarker()).toBeNull()
  expect(document.querySelector('.pitch-arrow')).not.toBeInTheDocument()
})

test('numer usunięty z drużyny zostaje w asyście po edycji notatki', async () => {
  await openWithPlayer({ events: [goal] })
  clickInList(/^Popraw: 10:00/)
  type('Notatka', 'x')
  clickInForm('Zapisz')

  await expectSaved([{ ...goal, note: 'x' }])
})

test('dawny gol można poprawić bez podawania asysty albo ją uzupełnić', async () => {
  const old: MatchEvent = { ...shot, result: 'goal' }
  await openWithPlayer({ events: [old] })
  expect(rows()[0]).toContain('asysta nieuzupełniona')
  clickInList(/^Popraw: 10:00/)
  type('Notatka', 'x')
  clickInForm('Zapisz')
  await expectSaved([{ ...old, note: 'x' }])

  clickInList(/^Popraw: 10:00/)
  choose('Asysta?', 'Tak')
  choose('Podający', 'Nieznany')
  fireEvent.click(screen.getByRole('img', { name: /połowa/ }), { clientX: 60, clientY: 30 })
  clickInForm('Zapisz')
  await expectSaved([
    {
      ...old,
      note: 'x',
      assist: { kind: 'pass', playerNumber: null, position: { x: 60, y: 30 } },
    },
  ])
})

test('gwiazdka dodaje akcję do raportu, zostaje po edycji i da się ją zdjąć', async () => {
  await openWithPlayer()
  const star = () => list().getByRole('button', { name: /^W raporcie: 10:00/ })
  expect(star()).toHaveAttribute('aria-pressed', 'false')
  fireEvent.click(star())
  expect(star()).toHaveAttribute('aria-pressed', 'true')

  clickInList(/^Popraw: 10:00/)
  type('Notatka', 'x')
  clickInForm('Zapisz')
  await expectSaved([corner, { ...shot, note: 'x', highlighted: true }])

  fireEvent.click(star())
  await expectSaved([corner, { ...shot, note: 'x' }])
})

test('gol jest w raporcie zawsze, więc jego gwiazdki nie da się zdjąć', async () => {
  await open({ events: [{ ...shot, result: 'goal' } as MatchEvent] })
  const star = list().getByRole('button', { name: /^W raporcie/ })

  expect(star).toBeDisabled()
  expect(star).toHaveAttribute('aria-pressed', 'true')
})

const filterBy = (group: string, name: string) =>
  fireEvent.click(within(list().getByRole('group', { name: group })).getByRole('button', { name }))
const heading = () => list().getByRole('heading').textContent

test('filtry zawężają listę, a nagłówek mówi, ile akcji widać', async () => {
  await open()
  expect(heading()).toBe('Zapisane akcje (2)')
  expect(list().queryByRole('group', { name: 'Wynik akcji' })).not.toBeInTheDocument()
  expect(list().queryByRole('group', { name: 'Zawodnik' })).not.toBeInTheDocument()

  filterBy('Rodzaj akcji', 'Strzał')
  filterBy('Drużyna', 'Gospodarze')
  filterBy('Zawodnik', '7')
  filterBy('Wynik akcji', 'Obroniony')
  expect(rows()).toEqual([expect.stringContaining('10:00 · Strzał')])
  expect(heading()).toBe('Zapisane akcje (1 z 2)')

  filterBy('Połowa', '2. połowa')
  expect(rows()).toEqual([])
  expect(heading()).toBe('Zapisane akcje (0 z 2)')
  expect(list().getByText('Żadna akcja nie pasuje do filtrów.')).toBeInTheDocument()

  clickInList('Wyczyść filtry')
  expect(rows()).toHaveLength(2)
  expect(heading()).toBe('Zapisane akcje (2)')
})

test('nowa akcja spoza filtra zapisuje się, a nagłówek pokazuje, że jest ukryta', async () => {
  await openWithPlayer()
  filterBy('Rodzaj akcji', 'Strzał')
  addLoss()

  expect(rows()).toHaveLength(1)
  expect(heading()).toBe('Zapisane akcje (1 z 3)')
  await waitFor(async () => expect((await loadMatch('a'))?.events).toHaveLength(3))
})

test('zmiana filtra zamyka pytanie o usunięcie, więc nie czeka ono na ukrytej akcji', async () => {
  await open()
  clickInList(/^Usuń: 10:00/)
  filterBy('Rodzaj akcji', 'Stały fragment')
  clickInList('Wyczyść filtry')

  expect(list().queryByRole('button', { name: 'Tak, usuń' })).not.toBeInTheDocument()
  expect(rows()).toHaveLength(2)
})

test('mecz bez akcji nie pokazuje filtrów', async () => {
  await open({ events: [] })

  expect(list().queryByRole('group')).not.toBeInTheDocument()
  expect(list().getByText('Nie ma jeszcze żadnej akcji.')).toBeInTheDocument()
})
