import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { App } from '../App'
import { FakePlayer, installFakeYouTube, removeFakeYouTube } from '../player/fakeYouTube'
import { createMatch, type GameBreak, type Match } from './match'
import { loadMatch, saveMatch } from './matchStore'

beforeEach(() => {
  history.replaceState(null, '', '/#mecz=a')
  installFakeYouTube()
})

afterEach(removeFakeYouTube)

async function showApp() {
  render(<App />, { wrapper: StrictMode })
  await screen.findByRole('region', { name: 'Przerwy w grze' })
  await waitFor(() => expect(FakePlayer.last.destroyed).toBe(false))
  FakePlayer.last.ready()
  return FakePlayer.last
}

async function open(breaks: GameBreak[] = [], changes: Partial<Match> = {}) {
  const match = createMatch('a', '2026-12-28')
  match.video = { videoId: 'abc_DEF-123', startSeconds: 0 }
  Object.assign(match.halves[0], { startSeconds: 275, endSeconds: 1490 })
  Object.assign(match.halves[1], { startSeconds: 2063, endSeconds: 3280 })
  await saveMatch({ ...match, breaks, ...changes })
  return showApp()
}

const finished = (id: string, startSeconds: number, endSeconds: number): GameBreak => ({
  id,
  startSeconds,
  endSeconds,
  reason: null,
})

function pressP(target: HTMLElement = document.body, options = {}) {
  fireEvent.keyDown(target, { key: 'p', ...options })
}

const section = () => within(screen.getByRole('region', { name: 'Przerwy w grze' }))
const row = (start: string) =>
  within(section().getByRole('group', { name: new RegExp(`^Przerwa od ${start} `) }))
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } })

async function expectSaved(times: [number, number | null][]) {
  await waitFor(async () => {
    const match = await loadMatch('a')
    expect(match?.breaks.map((item) => [item.startSeconds, item.endSeconds])).toEqual(times)
  })
}

test('klawisz P zaczyna i kończy przerwę', async () => {
  const player = await open()
  player.currentTime = 600.8
  pressP()
  expect(section().getByRole('status')).toHaveTextContent('Trwa przerwa od 10:00.')
  await expectSaved([[600, null]])

  player.currentTime = 660
  pressP(document.body, { key: 'P' })
  expect(section().getByRole('status')).toBeEmptyDOMElement()
  expect(row('10:00').getByLabelText('Koniec na nagraniu')).toHaveValue('11:00')
  await expectSaved([[600, 660]])
})

test('przycisk robi to samo co P', async () => {
  const player = await open()
  player.currentTime = 600
  fireEvent.click(section().getByRole('button', { name: 'Zacznij przerwę' }))
  player.currentTime = 660
  fireEvent.click(section().getByRole('button', { name: 'Zakończ przerwę' }))

  await expectSaved([[600, 660]])
})

test('P nie działa podczas pisania, z Ctrl ani przy przytrzymaniu', async () => {
  const player = await open()
  player.currentTime = 600
  pressP(screen.getByLabelText('Rozgrywki'))
  pressP(document.body, { ctrlKey: true })
  pressP(document.body, { repeat: true })

  expect(section().getByRole('button', { name: 'Zacznij przerwę' })).toBeInTheDocument()
  expect(section().queryByRole('group')).not.toBeInTheDocument()
})

test('niedokończona przerwa zostaje po odświeżeniu i można ją zakończyć', async () => {
  const player = await open()
  player.currentTime = 600
  pressP()
  await expectSaved([[600, null]])

  cleanup()
  const reopened = await showApp()
  expect(section().getByRole('status')).toHaveTextContent('Trwa przerwa od 10:00.')
  reopened.currentTime = 660
  pressP()
  await expectSaved([[600, 660]])
})

test('rodzaj można wybrać i zmienić, a przerwa na żądanie ma drużynę', async () => {
  await open([finished('p', 600, 660)])
  const timeout = row('10:00').getByRole('button', { name: 'Na żądanie: Goście' })
  fireEvent.click(timeout)
  expect(timeout).toHaveAttribute('aria-pressed', 'true')
  expect(row('10:00').getByRole('button', { name: 'Na żądanie: Gospodarze' })).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await waitFor(async () =>
    expect((await loadMatch('a'))?.breaks[0]?.reason).toEqual({ kind: 'timeout', team: 'away' }),
  )

  fireEvent.click(row('10:00').getByRole('button', { name: 'VAR' }))
  await waitFor(async () =>
    expect((await loadMatch('a'))?.breaks[0]?.reason).toEqual({ kind: 'var' }),
  )
})

test('czasy można poprawić, a nakładające się przerwy są odrzucane', async () => {
  await open([finished('p', 600, 660), finished('q', 700, 760)])
  type(row('10:00').getByLabelText('Koniec na nagraniu'), '12:00')
  expect(screen.getByRole('alert')).toHaveTextContent('nakładają się')
  expect(row('10:00').getByLabelText('Koniec na nagraniu')).toHaveValue('12:00')
  await expectSaved([[600, 660], [700, 760]])

  // The second break makes room, so both changes fit.
  type(row('11:40').getByLabelText('Początek na nagraniu'), '12:10')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  await expectSaved([[600, 720], [730, 760]])
})

test('usunięcie przerwy zapisuje też czas, który do niej nie pasował', async () => {
  await open([finished('p', 600, 660), finished('q', 700, 760)])
  type(row('10:00').getByLabelText('Koniec na nagraniu'), '12:00')
  fireEvent.click(row('11:40').getByRole('button', { name: 'Usuń przerwę' }))

  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  await expectSaved([[600, 720]])
})

test('pusty początek daje komunikat i nie zmienia zapisanego czasu', async () => {
  await open([finished('p', 600, 660)])
  const start = row('10:00').getByLabelText('Początek na nagraniu')
  type(start, '')

  expect(start).toHaveAccessibleDescription(/wpisz czas początku/i)
  await expectSaved([[600, 660]])
})

test('P zastępuje błędnie wpisany koniec trwającej przerwy', async () => {
  const player = await open([{ ...finished('p', 600, 0), endSeconds: null }])
  type(row('10:00').getByLabelText('Koniec na nagraniu'), '11:0')
  player.currentTime = 665
  pressP()

  expect(row('10:00').getByLabelText('Koniec na nagraniu')).toHaveValue('11:05')
  await expectSaved([[600, 665]])
})

test('przerwa poza połową daje komunikat, a poprawna go usuwa', async () => {
  const player = await open()
  player.currentTime = 100
  pressP()
  expect(screen.getByRole('alert')).toHaveTextContent('nie trwa żadna połowa')

  player.currentTime = 600
  pressP()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  await expectSaved([[600, null]])
})
