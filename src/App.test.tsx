import { act, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from './App'
import { canSaveMatches } from './match/matchStore'
import { FakePlayer, installFakeYouTube, removeFakeYouTube } from './player/fakeYouTube'

const LINK = 'https://www.youtube.com/watch?v=abc_DEF-123&t=1001s'

beforeEach(() => {
  history.replaceState(null, '', '/')
  vi.useFakeTimers()
  installFakeYouTube()
})

afterEach(() => {
  vi.useRealTimers()
  removeFakeYouTube()
  document.head.replaceChildren()
})

/** Opens a new match first, unless one is already open. */
async function openLink(link = LINK) {
  const create = screen.queryByRole('button', { name: 'Nowy mecz' })
  if (create) {
    fireEvent.click(create)
    // jsdom reports the changed address with a delay.
    act(() => void window.dispatchEvent(new HashChangeEvent('hashchange')))
  }
  // Async act lets the API promise settle.
  await act(async () =>
    fireEvent.change(screen.getByLabelText(/link do nagrania/i), { target: { value: link } }),
  )
}

async function openReadyPlayer() {
  render(<App />)
  await openLink()
  FakePlayer.last.ready()
  return FakePlayer.last
}

function goTo(text: string) {
  fireEvent.change(screen.getByLabelText(/przejdź do czasu/i), { target: { value: text } })
  fireEvent.click(screen.getByRole('button', { name: 'Przejdź' }))
}

test('pokazuje nazwę i opis aplikacji', () => {
  render(<App />)

  expect(screen.getByRole('heading', { level: 1, name: 'AmpAi' })).toBeInTheDocument()
  expect(screen.getByText(/analiza meczów ampfutbolu/i)).toBeInTheDocument()
})

test('zły link daje komunikat i nie otwiera odtwarzacza', async () => {
  render(<App />)
  await openLink('https://example.com/film')

  expect(screen.getByRole('alert')).toHaveTextContent(/to nie jest link/i)
  expect(screen.queryByRole('region', { name: 'Nagranie' })).not.toBeInTheDocument()
})

test('otwiera film od czasu z linku, a przyciski czekają na gotowość', async () => {
  render(<App />)
  await openLink()

  expect(FakePlayer.last.options.videoId).toBe('abc_DEF-123')
  expect(FakePlayer.last.options.playerVars?.start).toBe(1001)
  expect(screen.getByRole('button', { name: 'Odtwórz' })).toBeDisabled()

  FakePlayer.last.ready()
  expect(screen.getByRole('button', { name: 'Odtwórz' })).toBeEnabled()
})

test('przyciski sterują filmem', async () => {
  const player = await openReadyPlayer()

  fireEvent.click(screen.getByRole('button', { name: 'Odtwórz' }))
  expect(player.state).toBe(1)
  fireEvent.click(screen.getByRole('button', { name: 'Pauza' }))
  expect(player.state).toBe(2)

  fireEvent.click(screen.getByRole('button', { name: '+5 s' }))
  fireEvent.click(screen.getByRole('button', { name: '−5 s' }))
  expect(player.seeks).toEqual([1006, 1001])

  fireEvent.click(screen.getByRole('button', { name: '0,5×' }))
  expect(player.rate).toBe(0.5)
  expect(screen.getByRole('button', { name: '0,5×' })).toHaveAttribute('aria-pressed', 'true')
})

test('pokazuje czas z odtwarzacza', async () => {
  const player = await openReadyPlayer()
  player.currentTime = 3930.4
  act(() => vi.advanceTimersByTime(300))

  expect(screen.getByText('1:05:30 / 1:40:00')).toBeInTheDocument()
})

test('szybkie przewinięcia sumują się, choć odtwarzacz podaje jeszcze stary czas', async () => {
  const player = await openReadyPlayer()
  player.delaySeek = true

  fireEvent.keyDown(document.body, { key: 'ArrowRight' })
  fireEvent.keyDown(document.body, { key: 'ArrowRight' })
  expect(player.seeks).toEqual([1006, 1011])
})

test('po dalekim przewinięciu liczy się nowy czas, choć odtwarzacz długo podaje stary', async () => {
  const player = await openReadyPlayer()
  player.delaySeek = true
  goTo('5:00')
  act(() => vi.advanceTimersByTime(3000))
  expect(screen.getByText('5:00 / 1:40:00')).toBeInTheDocument()
  fireEvent.keyDown(document.body, { key: 'ArrowRight' })
  expect(player.seeks).toEqual([300, 305])

  // The player gets there and plays on, even past the place where the seek began.
  player.currentTime = 305
  act(() => vi.advanceTimersByTime(300))
  player.currentTime = 1002
  act(() => vi.advanceTimersByTime(300))
  expect(screen.getByText('16:42 / 1:40:00')).toBeInTheDocument()
})

test('przewinięcie, które się nie udało, nie zatrzymuje czasu na stałe', async () => {
  const player = await openReadyPlayer()
  player.delaySeek = true
  goTo('5:00')
  act(() => vi.advanceTimersByTime(11_000))

  expect(screen.getByText('16:41 / 1:40:00')).toBeInTheDocument()
})

test('przewinięcie w przód i zaraz z powrotem nie zatrzymuje czasu', async () => {
  const player = await openReadyPlayer()
  player.delaySeek = true
  fireEvent.keyDown(document.body, { key: 'ArrowRight' })
  fireEvent.keyDown(document.body, { key: 'ArrowLeft' })
  act(() => vi.advanceTimersByTime(300))
  player.currentTime = 1003
  act(() => vi.advanceTimersByTime(300))

  expect(screen.getByText('16:43 / 1:40:00')).toBeInTheDocument()
})

test('przewijanie nie wychodzi poza nagranie', async () => {
  const player = await openReadyPlayer()

  player.currentTime = 2
  fireEvent.keyDown(document.body, { key: 'ArrowLeft' })
  act(() => vi.advanceTimersByTime(2000))
  player.currentTime = 5999
  fireEvent.keyDown(document.body, { key: 'ArrowRight' })
  expect(player.seeks).toEqual([0, 6000])
})

test('spacja przełącza odtwarzanie raz, także gdy jest przytrzymana', async () => {
  const player = await openReadyPlayer()

  fireEvent.keyDown(document.body, { key: ' ' })
  fireEvent.keyDown(document.body, { key: ' ', repeat: true })
  expect(player.state).toBe(1)
})

test('skróty nie działają podczas pisania ani z klawiszem Ctrl', async () => {
  const player = await openReadyPlayer()

  const input = screen.getByLabelText(/przejdź do czasu/i)
  fireEvent.keyDown(input, { key: ' ' })
  fireEvent.keyDown(input, { key: 'ArrowRight' })
  fireEvent.keyDown(document.body, { key: 'ArrowRight', ctrlKey: true })
  expect(player.state).toBe(5)
  expect(player.seeks).toEqual([])
})

test('kliknięty myszą przycisk oddaje klawiaturę, a wybrany z klawiatury zostaje aktywny', async () => {
  await openReadyPlayer()
  const button = screen.getByRole('button', { name: '+5 s' })

  button.focus()
  fireEvent.click(button, { detail: 0 })
  expect(button).toHaveFocus()

  fireEvent.click(button, { detail: 1 })
  expect(button).not.toHaveFocus()
})

test('przechodzi do wpisanego czasu, a błędny czas odrzuca', async () => {
  const player = await openReadyPlayer()
  act(() => vi.advanceTimersByTime(300))

  goTo('16:4')
  expect(screen.getByRole('alert')).toHaveTextContent(/wpisz czas/i)
  goTo('2:00:00')
  expect(screen.getByRole('alert')).toHaveTextContent('Nagranie trwa 1:40:00.')
  expect(player.seeks).toEqual([])

  goTo('25:10')
  expect(player.seeks).toEqual([1510])
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test.each([
  [100, /usunięty albo jest prywatny/i],
  // YouTube reports these codes both for blocked embedding and for many missing videos.
  [101, /usunięty lub prywatny albo właściciel nie zezwala/i],
  [150, /usunięty lub prywatny albo właściciel nie zezwala/i],
  [5, /nie może odtworzyć/i],
])('błąd YouTube %s daje własny komunikat, także po gotowości', async (code, message) => {
  render(<App />)
  await openLink()
  FakePlayer.last.fail(code)
  FakePlayer.last.ready()

  expect(screen.getByRole('alert')).toHaveTextContent(message)
  expect(screen.getByRole('button', { name: 'Odtwórz' })).toBeDisabled()
})

test('odtwarzacz, który się nie zgłasza, oznacza brak połączenia', async () => {
  render(<App />)
  await openLink()
  act(() => vi.advanceTimersByTime(15_000))

  expect(screen.getByRole('alert')).toHaveTextContent(/brak połączenia/i)
})

test('po nieudanym pobraniu API można otworzyć ten sam link ponownie', async () => {
  removeFakeYouTube()
  // jsdom does not download scripts, so the test reports the result itself.
  render(<App />)
  await openLink()
  await act(async () => document.head.querySelector('script')?.dispatchEvent(new Event('error')))
  expect(screen.getByRole('alert')).toHaveTextContent(/brak połączenia/i)

  fireEvent.click(screen.getByRole('button', { name: 'Otwórz ponownie' }))
  installFakeYouTube()
  await act(async () => window.onYouTubeIframeAPIReady?.())
  FakePlayer.last.ready()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Odtwórz' })).toBeEnabled()
})

test('zmiana filmu i tryb StrictMode zostawiają jeden odtwarzacz', async () => {
  render(<App />, { wrapper: StrictMode })
  await openLink()
  const first = FakePlayer.last
  await openLink('https://youtu.be/xyz_DEF-456')

  expect(first.destroyed).toBe(true)
  expect(FakePlayer.last.destroyed).toBe(false)
  expect(FakePlayer.last.options.videoId).toBe('xyz_DEF-456')
})

test('zablokowana pamięć daje ostrzeżenie, a wpisany link i odtwarzacz zostają', async () => {
  const open = vi.spyOn(indexedDB, 'open').mockImplementation(() => {
    throw new DOMException('Zablokowane', 'SecurityError')
  })
  render(<App />)
  await openLink()
  FakePlayer.last.ready()

  expect(open).toHaveBeenCalled()
  expect(screen.getByText(/nie pozwala zapisać danych/i)).toBeInTheDocument()
  expect(screen.getByText(/nie udało się zapisać zmian/i)).toBeInTheDocument()
  expect(screen.getByLabelText(/link do nagrania/i)).toHaveValue(LINK)
  expect(screen.getByRole('button', { name: 'Odtwórz' })).toBeEnabled()
})

test('działająca pamięć nie daje ostrzeżenia', async () => {
  vi.useRealTimers()
  const put = vi.spyOn(IDBObjectStore.prototype, 'put')
  render(<App />)
  await vi.waitFor(() => expect(put).toHaveBeenCalled())
  await act(async () => new Promise((resolve) => setTimeout(resolve, 50)))

  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('zamknięta strona nie czeka na wynik sprawdzania pamięci', async () => {
  // fake-indexeddb needs real timers.
  vi.useRealTimers()
  const { unmount } = render(<App />)
  unmount()
  // Like the end of a test file: React would need the window to change anything.
  vi.stubGlobal('window', undefined)
  try {
    await canSaveMatches()
    await new Promise((resolve) => setTimeout(resolve, 20))
  } finally {
    vi.unstubAllGlobals()
  }
})
