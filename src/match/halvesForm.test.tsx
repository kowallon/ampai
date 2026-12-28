import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { App } from '../App'
import { FakePlayer, installFakeYouTube, removeFakeYouTube } from '../player/fakeYouTube'
import { createMatch, type Match } from './match'
import { loadMatch, saveMatch } from './matchStore'

const video = { videoId: 'abc_DEF-123', startSeconds: 0 }

beforeEach(() => {
  history.replaceState(null, '', '/#mecz=a')
  installFakeYouTube()
})

afterEach(removeFakeYouTube)

async function open(changes: Partial<Match> = {}) {
  await saveMatch({ ...createMatch('a', '2026-12-28'), ...changes })
  render(<App />, { wrapper: StrictMode })
  await screen.findByRole('group', { name: '1. połowa' })
}

async function openWithPlayer(changes: Partial<Match> = {}) {
  await open({ video, ...changes })
  await waitFor(() => expect(FakePlayer.last.destroyed).toBe(false))
  FakePlayer.last.ready()
  return FakePlayer.last
}

function half(number: 1 | 2) {
  return within(screen.getByRole('group', { name: `${number}. połowa` }))
}

function type(field: HTMLElement, value: string) {
  fireEvent.change(field, { target: { value } })
}

const start = (number: 1 | 2) => half(number).getByLabelText('Początek na nagraniu')
const end = (number: 1 | 2) => half(number).getByLabelText('Koniec na nagraniu')

async function expectSavedTimes(times: (number | null)[]) {
  await waitFor(async () => {
    const match = await loadMatch('a')
    expect(match?.halves.flatMap((h) => [h.startSeconds, h.endSeconds])).toEqual(times)
  })
}

/** Halves as in a match with 20-minute halves: 4:35–24:50 and 34:23–54:40. */
function markedHalves(): Match['halves'] {
  return [
    { startSeconds: 275, endSeconds: 1490, homeAttacks: 'right' },
    { startSeconds: 2063, endSeconds: 3280, homeAttacks: 'left' },
  ]
}

test('przyciski biorą pełne sekundy z odtwarzacza', async () => {
  const player = await openWithPlayer()
  player.currentTime = 275.9
  fireEvent.click(half(1).getByRole('button', { name: 'Ustaw początek' }))
  player.currentTime = 1490.2
  fireEvent.click(half(1).getByRole('button', { name: 'Ustaw koniec' }))

  expect(start(1)).toHaveValue('4:35')
  expect(end(1)).toHaveValue('24:50')
  await expectSavedTimes([275, 1490, null, null])
})

test('tuż po przewinięciu przycisk bierze nowy czas, choć odtwarzacz podaje stary', async () => {
  const player = await openWithPlayer()
  player.currentTime = 100
  player.delaySeek = true
  fireEvent.keyDown(document.body, { key: 'ArrowRight' })
  fireEvent.click(half(1).getByRole('button', { name: 'Ustaw początek' }))

  expect(start(1)).toHaveValue('1:45')
})

test('bez nagrania czasy można wpisać, a przyciski są wyłączone', async () => {
  await open()
  expect(half(1).getByRole('button', { name: 'Ustaw początek' })).toBeDisabled()
  type(start(1), '4:35')

  await expectSavedTimes([275, null, null, null])
})

test('pod filmem jest minuta meczu, a poza połowami „poza grą”', async () => {
  const player = await openWithPlayer({ halves: markedHalves() })
  expect(screen.getByText('poza grą')).toBeInTheDocument()

  // Still the last second of the half, although the player reports a fraction.
  player.currentTime = 1490.7
  expect(await screen.findByText('1. połowa, minuta 20+1')).toBeInTheDocument()
  player.currentTime = 1491
  expect(await screen.findByText('poza grą')).toBeInTheDocument()
  player.currentTime = 2063
  expect(await screen.findByText('2. połowa, minuta 21')).toBeInTheDocument()
})

test('zły czas nie zmienia zapisanego meczu, a poprawienie drugiego pola zapisuje oba', async () => {
  await open({ halves: markedHalves() })
  type(start(1), '25:00')
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Koniec 1. połowy musi być później niż jej początek. Tej zmiany nie zapisano.',
  )
  expect(start(1)).toHaveValue('25:00')
  await expectSavedTimes([275, 1490, 2063, 3280])

  type(end(1), '34:00')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  await expectSavedTimes([1500, 2040, 2063, 3280])
})

test('tekst, który nie jest czasem, daje komunikat przy polu i nie blokuje innych', async () => {
  await open({ halves: markedHalves() })
  type(end(2), '54:4')
  expect(end(2)).toHaveAccessibleDescription(/wpisz czas/i)
  type(start(1), '4:40')

  await expectSavedTimes([280, 1490, 2063, 3280])
})

test('nie można zostawić przerwy poza połową', async () => {
  await open({
    halves: markedHalves(),
    breaks: [{ id: 'p', startSeconds: 300, endSeconds: 330, reason: null }],
  })
  type(start(1), '5:10')

  expect(screen.getByRole('alert')).toHaveTextContent('Przerwa od 5:00 wychodzi poza połowę')
  await expectSavedTimes([275, 1490, 2063, 3280])
})

test('kierunek 1. połowy podpowiada drugą, a drugą można zmienić; wszystko zostaje', async () => {
  await open()
  fireEvent.click(half(1).getByRole('button', { name: /w lewo/i }))
  expect(half(2).getByRole('button', { name: /w prawo/i })).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(half(2).getByRole('button', { name: /w lewo/i }))
  expect(half(1).getByRole('button', { name: /w lewo/i })).toHaveAttribute('aria-pressed', 'true')

  await waitFor(async () =>
    expect((await loadMatch('a'))?.halves.map((h) => h.homeAttacks)).toEqual(['left', 'left']),
  )
})

test('po błędzie filmu przyciski połów są wyłączone', async () => {
  const player = await openWithPlayer()
  expect(half(1).getByRole('button', { name: 'Ustaw koniec' })).toBeEnabled()
  act(() => player.fail(150))
  expect(half(1).getByRole('button', { name: 'Ustaw koniec' })).toBeDisabled()
})
