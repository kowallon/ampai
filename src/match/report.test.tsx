import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { FakePlayer, installFakeYouTube, removeFakeYouTube } from '../player/fakeYouTube'
import { createMatch, type Match, type MatchEvent, type Shot } from './match'
import { loadMatch, saveMatch } from './matchStore'

beforeEach(() => {
  history.replaceState(null, '', '/#mecz=a/raport')
  document.title = 'AmpAi'
  installFakeYouTube()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  removeFakeYouTube()
})

const base = { note: '', source: 'human', approved: true, highlighted: false } as const
const goal: Shot = {
  ...base,
  id: 'gol',
  type: 'shot',
  seconds: 600,
  team: 'home',
  playerNumber: 7,
  position: { x: 90, y: 20 },
  result: 'goal',
  setPieceId: null,
  assist: { kind: 'pass', playerNumber: 10, position: { x: 60, y: 70 } },
}
const secondHalfShot: Shot = {
  ...goal,
  id: 'strzal',
  seconds: 2100,
  position: { x: 80, y: 30 },
  result: 'saved',
  assist: null,
}
const loss: MatchEvent = {
  ...base,
  id: 'strata',
  type: 'dangerous-loss',
  seconds: 700,
  team: 'away',
  playerNumber: 9,
  position: { x: 20, y: 40 },
  result: 'nothing',
}

async function open(changes: Partial<Match> = {}) {
  const match = createMatch('a', '2026-12-28')
  match.video = { videoId: 'abc_DEF-123', startSeconds: 275 }
  Object.assign(match.halves[0], { startSeconds: 275, endSeconds: 1490 })
  Object.assign(match.halves[1], { startSeconds: 2063, endSeconds: 3280 })
  match.teams.home.name = 'Czerwoni'
  match.teams.away.name = 'Niebiescy'
  match.score = { home: 1, away: 0 }
  match.events = [secondHalfShot, loss, goal]
  await saveMatch({ ...match, ...changes })
  render(<App />, { wrapper: StrictMode })
  await screen.findByRole('heading', { name: /^Raport/ })
}

const region = (name: string) => within(screen.getByRole('region', { name }))
const row = (section: string, name: string) =>
  region(section)
    .getByRole('row', { name: new RegExp(`^${name}`) })
    .textContent

test('raport pokazuje porównanie drużyn, zawodników i mapy strzałów', async () => {
  await open()

  // Home: first half, second half, total; then the same for the away team.
  expect(row('Porównanie drużyn', 'Gole')).toBe('Gole101000')
  expect(row('Porównanie drużyn', 'Strzały 1')).toBe('Strzały112000')
  expect(row('Porównanie drużyn', 'Groźne straty')).toBe('Groźne straty000101')
  expect(row('Zawodnicy', '7')).toBe('72100')
  expect(row('Zawodnicy', '10')).toBe('100010')
  expect(row('Skąd padały asysty', 'Prawa strona')).toBe('Prawa strona010')
  expect(
    screen.getByRole('img', { name: 'Mapa strzałów, Czerwoni: Gol: 1, Obroniony: 1' }),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('img', { name: 'Mapa strzałów, Niebiescy: brak strzałów' }),
  ).toBeInTheDocument()
  expect(screen.queryByRole('note')).not.toBeInTheDocument()
})

test('strzały z obu połów są na mapie po tej samej stronie', async () => {
  await open()
  const map = screen.getByRole('img', { name: /Czerwoni/ })
  const places = [...map.querySelectorAll('.shot')].map((shot) => shot.getAttribute('transform'))

  // 80% and 90% of 60 m; the home team attacks left on the recording in the second half.
  expect(places).toEqual(['translate(48 12)', 'translate(54 8)'])
  expect(map.querySelectorAll('.pitch-arrow')).toHaveLength(1)
})

test('kliknięcie akcji przewija film, a link prowadzi do tej samej sekundy', async () => {
  await open()
  const highlight = { name: '1. połowa, minuta 6 · Strzał · Czerwoni · nr 7 · Gol · asysta: nr 10' }
  expect(screen.getByRole('button', highlight)).toBeDisabled()
  await waitFor(() => expect(FakePlayer.last.destroyed).toBe(false))
  FakePlayer.last.ready()
  fireEvent.click(screen.getByRole('button', highlight))

  expect(FakePlayer.last.seeks).toEqual([600])
  expect(screen.getByRole('link', { name: 'YouTube 10:00' })).toHaveAttribute(
    'href',
    'https://www.youtube.com/watch?v=abc_DEF-123&t=600s',
  )
})

test('najważniejsze akcje to gole i akcje z gwiazdką, w kolejności nagrania', async () => {
  await open({ events: [secondHalfShot, { ...loss, highlighted: true, note: 'Zły wybór' }, goal] })
  const items = region('Najważniejsze akcje').getAllByRole('listitem')

  expect(items).toHaveLength(2)
  expect(items[0]).toHaveTextContent('Gol')
  expect(items[1]).toHaveTextContent(/Groźna strata.*Zły wybór/)
})

test('niezgodny wynik i nieuzupełniona asysta dają ostrzeżenia', async () => {
  await open({ score: { home: 2, away: null }, events: [{ ...goal, assist: null }] })
  const notes = screen.getAllByRole('note').map((note) => note.textContent)

  expect(notes[0]).toMatch(/Zapisane gole \(1:0\).*meczu \(2:\?\)/)
  expect(notes[1]).toMatch(/nieuzupełnioną asystą: 1/)
})

test('samobój zgadza się z wynikiem i jest wyjaśniony', async () => {
  await open({
    score: { home: 0, away: 1 },
    events: [{ ...goal, team: 'away', result: 'own-goal', playerNumber: null, assist: null }],
  })

  expect(screen.queryByRole('note')).not.toBeInTheDocument()
  expect(row('Porównanie drużyn', 'Gole')).toBe('Gole000101')
  expect(screen.getByText(/samobójach rywala.*Niebiescy: 1/)).toBeInTheDocument()
})

test('raport bez akcji, nazw, wyniku i filmu się otwiera', async () => {
  const empty = createMatch('a', '2026-12-28')
  await open({ ...empty })

  expect(screen.getAllByText('Brak strzałów.')).toHaveLength(2)
  expect(row('Stałe fragmenty', 'Rożny')).toBe('Rożny000000')
  expect(screen.queryByRole('region', { name: 'Nagranie' })).not.toBeInTheDocument()
})

test('wnioski trenera zostają po odświeżeniu i są w wersji do druku', async () => {
  await open()
  fireEvent.change(screen.getByLabelText('Wnioski trenera'), { target: { value: 'Więcej\nstrzałów ' } })
  await waitFor(async () => expect((await loadMatch('a'))?.coachNotes).toBe('Więcej\nstrzałów '))
  cleanup()
  render(<App />)

  expect(await screen.findByLabelText('Wnioski trenera')).toHaveValue('Więcej\nstrzałów ')
  expect(document.querySelector('.printed-notes')).toHaveTextContent('Więcej strzałów')
})

test('przycisk drukuje, a tytuł strony jest nazwą pliku tylko w raporcie', async () => {
  const print = vi.spyOn(window, 'print').mockImplementation(() => {})
  await open()
  fireEvent.click(screen.getByRole('button', { name: /PDF/ }))
  expect(print).toHaveBeenCalledOnce()
  expect(document.title).toBe('Raport- Czerwoni – Niebiescy 1-0, 28.12.2026')

  location.hash = '#mecz=a'
  expect(await screen.findByRole('link', { name: /Raport z meczu/ })).toHaveAttribute('href', '#mecz=a/raport')
  expect(document.title).toBe('AmpAi')
})

test('raport nieistniejącego meczu daje komunikat', async () => {
  render(<App />)

  expect(await screen.findByRole('alert')).toHaveTextContent('Tego meczu nie ma')
})
