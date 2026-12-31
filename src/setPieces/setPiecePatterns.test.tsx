import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { FakePlayer, installFakeYouTube, removeFakeYouTube } from '../player/fakeYouTube'
import { createRival, type Rival } from './rival'
import { loadRival, saveRival } from './rivalStore'
import { samplePatternRival } from './sampleRival'

beforeEach(installFakeYouTube)

afterEach(() => {
  vi.restoreAllMocks()
  removeFakeYouTube()
})

async function openRival(rival: Rival = samplePatternRival()) {
  await saveRival(rival)
  history.replaceState(null, '', `/#rywal=${rival.id}`)
  render(<App />, { wrapper: StrictMode })
  await screen.findByRole('heading', { name: `${rival.name}: stałe fragmenty` })
  await act(async () => {})
}

const region = (name: string | RegExp) => within(screen.getByRole('region', { name }))
const filters = () => region('Szukanie schematu')
const summary = () => region('Zestawienie')
const list = () => region(/^Stałe fragmenty/)
const choose = (group: string, answer: string) =>
  fireEvent.click(
    within(filters().getByRole('group', { name: group })).getByRole('button', { name: answer }),
  )
const smallMaps = () => list().queryAllByRole('img', { name: /^Mała mapa/ })
const table = (name: string) =>
  within(summary().getByRole('table', { name }))
    .getAllByRole('row')
    .map((row) => [...row.children].map((cell) => cell.textContent).join(' '))
const status = () => filters().getByRole('status').textContent

test('małe mapy pokazują fragmenty ze wszystkich meczów, a filtry zawężają też zestawienie', async () => {
  await openRival()
  // The one without the place of the ball has no map.
  expect(smallMaps()).toHaveLength(7)
  expect(status()).toContain('Pokazane 8 z 8 stałych fragmentów, z 3 meczów.')
  expect(summary().getByText('Podstawa: 8 stałych fragmentów z 3 meczów.')).toBeInTheDocument()
  expect(table('Rodzaj')).toEqual(['Rożny 4', 'Wolny 2', 'Aut 1', 'Brak odpowiedzi 1'])
  expect(table('Słupek')).toEqual(['Krótki 3', 'Długi 2', 'Brak odpowiedzi 3'])
  expect(table('Gole')).toEqual(['Razem z samobójami 3'])
  expect(table('Kto strzelał')).toEqual(['Numer Strzały Gole', '7 2 1', '9 1 1', 'Nieznany 1 0'])

  choose('Rodzaj', 'Rożny')
  choose('Słupek', 'Krótki')
  expect(status()).toContain('Pokazane 3 z 8 stałych fragmentów, z 3 meczów.')
  expect(smallMaps()).toHaveLength(3)
  expect(table('Rodzaj')).toEqual(['Rożny 3', 'Wolny 0', 'Aut 0', 'Brak odpowiedzi 0'])
  expect(summary().getByRole('img')).toHaveAccessibleName(
    'Wspólna mapa: miejsca piłki: 3, pierwsze podania: 2, strzały: 1, samobóje broniących: 1',
  )

  fireEvent.click(filters().getByRole('button', { name: 'Pokaż wszystkie' }))
  expect(smallMaps()).toHaveLength(7)
})

test('filtry bez wyniku dają komunikat zamiast pustego ekranu', async () => {
  await openRival()
  choose('Rodzaj', 'Aut')
  choose('Zakończenie', 'Gol')
  expect(status()).toContain('Pokazane 0 z 8 stałych fragmentów.')
  expect(list().getByText('Żaden fragment nie pasuje do wybranych filtrów.')).toBeInTheDocument()
  expect(summary().getByText('Podstawa: 0 stałych fragmentów.')).toBeInTheDocument()
  expect(summary().queryByRole('table')).not.toBeInTheDocument()
})

test('kliknięcie małej mapy przewija do filmu właściwego meczu i nie rusza filtrów', async () => {
  const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
  await openRival()
  choose('Mecz', 'Czerwoni, 01.11.2026')
  await act(async () => fireEvent.click(smallMaps()[0]!))
  const player = FakePlayer.last
  expect(player.options.videoId).toBe('film_mecz_2')
  player.ready()
  expect(player.seeks).toEqual([100])
  expect(player.state).toBe(1)
  expect(scroll.mock.contexts.at(-1)).toHaveClass('rival-workspace')
  expect(status()).toContain('Pokazane 2 z 8')
})

test('kliknięcie strzału i podania na wspólnej mapie otwiera ich fragment', async () => {
  await openRival()
  const map = summary().getByRole('img')
  const find = (title: string) =>
    [...map.querySelectorAll('.shot')].filter((mark) =>
      mark.querySelector('title')?.textContent?.startsWith(title),
    )
  // The pass and the shot of the same set piece.
  const [pass, shot] = find('1:40, Rożny, strzał: samobój')
  await act(async () => fireEvent.click(shot!))
  expect(FakePlayer.last.options.videoId).toBe('film_mecz_2')
  FakePlayer.last.ready()
  fireEvent.click(pass!)
  expect(FakePlayer.last.seeks).toEqual([100, 100])
})

test('podczas opisywania filtry znikają, małe mapy nie działają, a po zamknięciu wybór wraca', async () => {
  await openRival()
  choose('Rodzaj', 'Rożny')
  fireEvent.click(screen.getByRole('button', { name: /Dodaj stały fragment/ }))
  expect(screen.queryByRole('region', { name: 'Szukanie schematu' })).not.toBeInTheDocument()
  fireEvent.click(smallMaps()[2]!)
  expect(FakePlayer.last.options.videoId).toBe('film_mecz_1')
  fireEvent.click(screen.getByRole('button', { name: 'Anuluj (Esc)' }))
  expect(status()).toContain('Pokazane 4 z 8')
})

test('usunięcie wybranego meczu wraca do wszystkich meczów', async () => {
  await openRival()
  choose('Mecz', 'Czerwoni, 01.11.2026')
  fireEvent.click(screen.getByRole('button', { name: 'Usuń mecz: Czerwoni, 01.11.2026' }))
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Tak, usuń' })))
  expect(status()).toContain('Pokazane 6 z 6 stałych fragmentów, z 2 meczów.')
})

test('wspólna mapa ostrzega o innych wymiarach tylko dla pokazanych meczów', async () => {
  const rival = samplePatternRival()
  rival.matches[1]!.pitch = { lengthMeters: 55, widthMeters: 35 }
  await openRival(rival)
  expect(summary().getByText(/różne wymiary/)).toBeInTheDocument()
  choose('Mecz', 'Niebiescy, 01.12.2026')
  expect(summary().queryByText(/różne wymiary/)).not.toBeInTheDocument()
})

test('pusta analiza się otwiera, a wnioski trenera się zapisują', async () => {
  await openRival(createRival('pusty', 'Szarzy'))
  expect(screen.queryByRole('region', { name: 'Zestawienie' })).not.toBeInTheDocument()
  fireEvent.change(screen.getByRole('textbox', { name: 'Wnioski trenera' }), {
    target: { value: 'Pilnować krótkiego słupka' },
  })
  await screen.findByText('Zapisano')
  expect((await loadRival('pusty'))?.notes).toBe('Pilnować krótkiego słupka')
})

test('gole są na wspólnej mapie na wierzchu, nad innymi strzałami', async () => {
  await openRival()
  const marks = [...summary().getByRole('img').querySelectorAll('[class^="shot-"]:not(.shot-target)')]
  expect(marks.map((mark) => mark.getAttribute('class'))).toEqual([
    'shot-missed',
    'shot-saved',
    'shot-own-goal',
    'shot-goal',
    'shot-goal',
  ])
})
