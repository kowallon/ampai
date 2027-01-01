import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { createMatch } from '../match/match'
import { listMatches, saveMatch } from '../match/matchStore'
import { FakePlayer, installFakeYouTube, removeFakeYouTube } from '../player/fakeYouTube'
import type { Rival } from './rival'
import { listRivals, loadRival, saveRival } from './rivalStore'
import { sampleRival, sampleRivalMatch } from './sampleRival'

beforeEach(() => {
  installFakeYouTube()
  // The half of the pitch is drawn with 10 pixels for a meter.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 400, 300))
  history.replaceState(null, '', '/')
})

afterEach(() => {
  vi.restoreAllMocks()
  removeFakeYouTube()
})

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const click = (name: string | RegExp) => fireEvent.click(button(name))
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
/** The two parts without which a set piece cannot be saved. */
function fillRequired() {
  click('Rożny')
  fireEvent.click(screen.getByRole('img', { name: /^Połowa boiska/ }), { clientX: 0, clientY: 0 })
}
const region = (name: string | RegExp) => within(screen.getByRole('region', { name }))
const setPieces = () =>
  region(/^Stałe fragmenty/)
    .queryAllByRole('listitem')
    // The legend of the maps is a list too.
    .filter((item) => !item.closest('.legend'))
    .map((item) => item.querySelector('.event-show')?.textContent)

/** jsdom reports the changed address with a delay. */
const reportAddress = () => act(() => void window.dispatchEvent(new HashChangeEvent('hashchange')))

async function openHome() {
  render(<App />, { wrapper: StrictMode })
  type('Drużyna do analizy', 'x')
  await waitFor(() => expect(button('Dodaj drużynę')).toBeEnabled())
}

function addRival(name: string) {
  type('Drużyna do analizy', name)
  click('Dodaj drużynę')
  reportAddress()
}

async function openRival(rival: Rival = sampleRival()) {
  await saveRival(rival)
  history.replaceState(null, '', `/#rywal=${rival.id}`)
  render(<App />, { wrapper: StrictMode })
  await screen.findByRole('heading', { name: `${rival.name}: stałe fragmenty` })
  // The player appears after the promise of the API.
  await act(async () => {})
}

test('dodany rywal ma własny adres, zapisuje się i zostaje po odświeżeniu', async () => {
  await openHome()
  addRival('  Żółci ')

  expect(screen.getByRole('heading', { name: 'Żółci: stałe fragmenty' })).toBeInTheDocument()
  await screen.findByText('Zapisano')
  const [saved] = await listRivals()
  expect(saved?.name).toBe('Żółci')
  expect(location.hash).toBe(`#rywal=${saved?.id}`)
  expect(await listMatches()).toEqual([])
})

test('powrót na stronę główną pokazuje rywala z liczbą meczów i fragmentów', async () => {
  await openRival()
  location.hash = ''
  reportAddress()

  const list = within(await screen.findByRole('region', { name: 'Stałe fragmenty' }))
  expect(await list.findByRole('link', { name: 'Żółci' })).toHaveAttribute('href', '#rywal=rywal-1')
  expect(list.getByText('2 mecze, 3 stałe fragmenty')).toBeInTheDocument()
})

test('ta sama nazwa inną wielkością liter otwiera istniejącą analizę', async () => {
  await saveRival(sampleRival())
  await openHome()
  addRival('ŻÓŁCI')

  await screen.findByRole('heading', { name: 'Żółci: stałe fragmenty' })
  expect(location.hash).toBe('#rywal=rywal-1')
  expect(await listRivals()).toEqual([sampleRival()])
})

test('usunięcie rywala wymaga potwierdzenia i nie rusza meczów', async () => {
  const match = createMatch('mecz', '2026-12-28')
  await saveMatch(match)
  await saveRival(sampleRival())
  await openHome()
  click('Usuń analizę: Żółci')
  click('Anuluj')
  expect(await listRivals()).toHaveLength(1)

  click('Usuń analizę: Żółci')
  click('Tak, usuń')
  await waitFor(() => expect(screen.queryByRole('link', { name: 'Żółci' })).not.toBeInTheDocument())
  expect(await listRivals()).toEqual([])
  expect(await listMatches()).toEqual([match])
})

test('zmiana nazwy się zapisuje, a pusta i zajęta nazwa nie', async () => {
  await saveRival({ ...sampleRival('inny', 'Czerwoni') })
  await openRival()
  // The other names are read from the database after the screen opens.
  await act(async () => new Promise((resolve) => setTimeout(resolve, 50)))

  type('Nazwa analizowanej drużyny', ' czerwoni')
  expect(screen.getByRole('alert')).toHaveTextContent(/już jest/)
  type('Nazwa analizowanej drużyny', ' ')
  expect(screen.getByRole('alert')).toHaveTextContent('Wpisz nazwę drużyny.')
  expect(await loadRival('rywal-1')).toEqual(sampleRival())

  type('Nazwa analizowanej drużyny', 'Żółci Łódź')
  await screen.findByText('Zapisano')
  expect((await loadRival('rywal-1'))?.name).toBe('Żółci Łódź')
  expect(location.hash).toBe('#rywal=rywal-1')
})

test('nieznany adres rywala daje komunikat', async () => {
  history.replaceState(null, '', '/#rywal=nie-ma')
  render(<App />)

  expect(await screen.findByRole('alert')).toHaveTextContent(/nie ma w tej przeglądarce/)
})

test('przy zablokowanej pamięci jest ostrzeżenie, a rywala można otworzyć', async () => {
  vi.spyOn(indexedDB, 'open').mockImplementation(() => {
    throw new DOMException('Zablokowane', 'SecurityError')
  })
  await openHome()
  addRival('Żółci')

  expect(screen.getByRole('heading', { name: 'Żółci: stałe fragmenty' })).toBeInTheDocument()
  expect(screen.getByText(/nie pozwala zapisać danych/)).toBeInTheDocument()
  expect(await screen.findByText(/Nie udało się zapisać zmian/)).toBeInTheDocument()
})

test('F zatrzymuje film i zapisuje jego czas we fragmencie otwartego meczu', async () => {
  await openRival({ ...sampleRival(), setPieces: [] })
  const player = FakePlayer.last
  expect(player.options.videoId).toBe('film_nowy_1')
  player.ready()
  act(() => player.playVideo())
  player.currentTime = 1001.7
  fireEvent.keyDown(document.body, { key: 'f' })

  expect(player.state).toBe(2)
  expect(screen.getByLabelText(/Czas na nagraniu/)).toHaveValue('16:41')
  fillRequired()
  click('Zapisz')
  expect(player.state).toBe(1)
  expect(setPieces()).toEqual(['16:41, Rożny, Niebiescy, 01.11.2026'])
  await screen.findByText('Zapisano')
  expect((await loadRival('rywal-1'))?.setPieces).toMatchObject([
    { matchId: 'nowy', seconds: 1001, source: 'human', approved: true },
  ])
})

test('kliknięcie fragmentu włącza jego nagranie we właściwej sekundzie', async () => {
  await openRival()
  const first = FakePlayer.last
  first.ready()
  click('5:00, Niebiescy, 01.11.2026')
  expect(first.seeks).toEqual([300])
  expect(first.state).toBe(1)

  await act(async () => click('16:41, Czerwoni, 01.10.2026'))
  expect(first.destroyed).toBe(true)
  const second = FakePlayer.last
  expect(second.options.videoId).toBe('film_stary1')
  second.ready()
  expect(second.seeks).toEqual([1001])
  expect(second.state).toBe(1)

  // The same one again, after the coach has moved the video.
  second.currentTime = 5
  click('16:41, Czerwoni, 01.10.2026')
  expect(second.seeks).toEqual([1001, 1001])
})

test('gdy film się jeszcze ładuje, liczy się ostatnio kliknięty fragment', async () => {
  await openRival()
  await act(async () => click('16:41, Czerwoni, 01.10.2026'))
  await act(async () => click('5:00, Niebiescy, 01.11.2026'))
  await act(async () => click('15:00, Rożny, strzał: gol, Niebiescy, 01.11.2026'))
  const player = FakePlayer.last
  expect(player.options.videoId).toBe('film_nowy_1')
  player.ready()

  expect(player.seeks).toEqual([900])
})

test('w meczu bez linku czas wpisuje się ręcznie albo pomija', async () => {
  await openRival({
    ...sampleRival(),
    matches: [sampleRivalMatch('bez', '2026-11-01')],
    setPieces: [],
  })
  expect(screen.getByRole('note')).toHaveTextContent(/nie ma linku/)

  click(/Dodaj stały fragment/)
  fillRequired()
  click('Zapisz')
  click(/Dodaj stały fragment/)
  fillRequired()
  type(/Czas na nagraniu/, '16:4')
  click('Zapisz')
  expect(screen.getByText(/Wpisz czas.*Fragmentu jeszcze nie zapisano/)).toBeInTheDocument()
  type(/Czas na nagraniu/, '16:41')
  click('Zapisz')

  expect(setPieces()).toEqual([
    '16:41, Rożny, Przeciwnik nieuzupełniony, 01.11.2026',
    'bez czasu, Rożny, Przeciwnik nieuzupełniony, 01.11.2026',
  ])
})

test('poprawienie czasu zmienia tylko ten fragment', async () => {
  await openRival()
  click('Popraw: 16:41, Czerwoni, 01.10.2026')
  expect(button('5:00, Niebiescy, 01.11.2026')).toBeDisabled()
  fillRequired()
  type(/Czas na nagraniu/, '10:00')
  click('Zapisz')
  await screen.findByText('Zapisano')

  const [first, second, third] = sampleRival().setPieces
  expect((await loadRival('rywal-1'))?.setPieces).toEqual([
    first,
    { ...second, seconds: 600, kind: 'corner', ball: { x: 100, y: 0 } },
    third,
  ])
})

test('błędny link i usunięty film dają komunikat, a fragmenty zostają', async () => {
  await openRival()
  FakePlayer.last.fail(100)
  expect(screen.getByRole('alert')).toHaveTextContent(/usunięty albo jest prywatny/)
  expect(setPieces()).toHaveLength(3)
  expect(button(/Dodaj stały fragment/)).toBeEnabled()

  type(/Link do nagrania/, 'https://example.com')
  expect(screen.getByText(/To nie jest link/)).toBeInTheDocument()
  expect(await loadRival('rywal-1')).toEqual(sampleRival())

  await act(async () => type(/Link do nagrania/, 'https://youtu.be/abc_DEF-123'))
  expect(FakePlayer.last.options.videoId).toBe('abc_DEF-123')
  expect(setPieces()).toHaveLength(3)
})

test('usunięcie meczu podaje liczbę fragmentów i usuwa tylko je', async () => {
  await openRival()
  click('Usuń mecz: Niebiescy, 01.11.2026')
  expect(screen.getByText(/Usunąć na stałe mecz i 2 stałe fragmenty\?/)).toBeInTheDocument()
  await act(async () => click('Tak, usuń'))

  expect(setPieces()).toEqual(['16:41, Czerwoni, 01.10.2026'])
  expect(FakePlayer.last.options.videoId).toBe('film_stary1')
  await screen.findByText('Zapisano')
  expect((await loadRival('rywal-1'))?.matches).toEqual([sampleRival().matches[0]])
})

test('nowy mecz od razu się otwiera, a zmiana daty nie przełącza na inny', async () => {
  await openRival()
  click('Dodaj mecz')
  type('Przeciwnik', 'Zieloni')
  type('Data', '2020-01-01')

  expect(screen.getByLabelText('Przeciwnik')).toHaveValue('Zieloni')
  expect(button(/^Zieloni, 01.01.2020/)).toHaveAttribute('aria-current', 'true')
  await screen.findByText('Zapisano')
  expect((await loadRival('rywal-1'))?.matches[2]).toMatchObject({
    opponent: 'Zieloni',
    date: '2020-01-01',
    video: null,
    pitch: { lengthMeters: 60, widthMeters: 40 },
  })
})

test('próba dodania drużyny bez nazwy oznacza pole na czerwono', async () => {
  await openHome()
  type('Drużyna do analizy', ' ')
  const field = screen.getByLabelText('Drużyna do analizy')
  expect(field).toBeRequired()
  expect(field).toHaveAttribute('aria-invalid', 'false')
  click('Dodaj drużynę')
  expect(field).toHaveAttribute('aria-invalid', 'true')
  expect(screen.getByRole('alert')).toHaveTextContent('Wpisz nazwę drużyny.')
  type('Drużyna do analizy', 'Zieloni')
  expect(field).toHaveAttribute('aria-invalid', 'false')
})
