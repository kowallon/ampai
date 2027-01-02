import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { createMatch, type Match } from '../match/match'
import { createRival, type Rival } from '../setPieces/rival'
import { AiScreen } from './AiScreen'
import { disconnect, setConnection } from './openRouterConnection'
import { LOGIN_KEY } from './openRouterLogin'

beforeEach(() => {
  history.replaceState(null, '', '/')
  sessionStorage.clear()
  disconnect()
})

afterEach(() => vi.restoreAllMocks())

function renderAndConnect(unsaved: { match?: Match; rival?: Rival } = {}) {
  const openPage = vi.fn()
  const unsavedRef = { current: unsaved.match ?? null }
  const unsavedRivalRef = { current: unsaved.rival ?? null }
  render(
    <AiScreen unsavedRef={unsavedRef} unsavedRivalRef={unsavedRivalRef} openPage={openPage} />,
  )
  const connect = () => fireEvent.click(screen.getByRole('button', { name: 'Połącz z OpenRouter' }))
  connect()
  return { openPage, unsavedRef, connect }
}

test('ze strony głównej otwiera się połączenie z AI, a „Wstecz” wraca do listy meczów', async () => {
  render(<App />)
  fireEvent.click(screen.getByRole('link', { name: 'Połączenie z AI' }))

  expect(await screen.findByRole('heading', { name: 'Połączenie z AI' })).toBeInTheDocument()
  expect(location.hash).toBe('#ai')
  expect(screen.queryByRole('heading', { name: 'Mecze' })).not.toBeInTheDocument()

  act(() => history.back())
  expect(await screen.findByRole('heading', { name: 'Mecze' })).toBeInTheDocument()
})

test('ekran mówi, kto płaci i co jest wysyłane', () => {
  history.replaceState(null, '', '/#ai')
  render(<App />)

  expect(screen.getByText(/działają bez niego/)).toBeInTheDocument()
  expect(screen.getByText(/koszt obciąża to konto/)).toBeInTheDocument()
  expect(screen.getByText(/danych meczu nie wysyła/i)).toBeInTheDocument()
})

test('przycisk otwiera logowanie, z którego wraca się do AmpAi', async () => {
  const { openPage } = renderAndConnect()

  await vi.waitFor(() => expect(openPage).toHaveBeenCalledOnce())
  const address = new URL(openPage.mock.calls[0]![0])
  expect(address.origin).toBe('https://openrouter.ai')
  // OpenRouter cuts off a final "/", and the app does not open at "/ampai".
  expect(address.searchParams.get('callback_url')).toBe(
    `${location.origin}${import.meta.env.BASE_URL}index.html`,
  )
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test.each([
  ['mecz', { match: createMatch('m1', '2027-01-02') }, '#mecz=m1'],
  ['rywal', { rival: createRival('r1', 'Zmyśleni') }, '#rywal=r1'],
])('niezapisany %s zatrzymuje logowanie', async (_, unsaved, address) => {
  const { openPage } = renderAndConnect(unsaved)

  expect(await screen.findByRole('alert')).toHaveTextContent(/nie wszystkie zmiany są zapisane/i)
  expect(screen.getByRole('link', { name: 'Otwórz niezapisaną analizę' })).toHaveAttribute(
    'href',
    address,
  )
  expect(openPage).not.toHaveBeenCalled()
  expect(sessionStorage.getItem(LOGIN_KEY)).toBeNull()
})

test('po zapisaniu zmian można się zalogować', async () => {
  const { openPage, unsavedRef, connect } = renderAndConnect({
    match: createMatch('m1', '2027-01-02'),
  })
  unsavedRef.current = null
  connect()

  await vi.waitFor(() => expect(openPage).toHaveBeenCalledOnce())
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('zablokowana pamięć karty daje komunikat zamiast przejścia', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Blocked', 'SecurityError')
  })
  const { openPage } = renderAndConnect()

  expect(await screen.findByRole('alert')).toHaveTextContent(/nie udało się rozpocząć logowania/i)
  expect(openPage).not.toHaveBeenCalled()
})

test('po połączeniu można się rozłączyć, a klucza nie widać na ekranie', () => {
  history.replaceState(null, '', '/#ai')
  setConnection({ status: 'connecting' })
  render(<App />)
  expect(screen.getByRole('button', { name: 'Połącz z OpenRouter' })).toBeDisabled()

  act(() => setConnection({ status: 'connected', key: 'zmyslony-klucz' }))
  expect(screen.getByText('Połączono z OpenRouter.')).toBeInTheDocument()
  expect(document.body.innerHTML).not.toContain('zmyslony-klucz')
  expect(screen.getByRole('link', { name: 'liście kluczy' })).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Rozłącz' }))
  expect(screen.getByRole('button', { name: 'Połącz z OpenRouter' })).toBeEnabled()
  expect(screen.queryByText('Połączono z OpenRouter.')).not.toBeInTheDocument()
})

test('klucz zostaje po przejściu na inny ekran', async () => {
  history.replaceState(null, '', '/#ai')
  setConnection({ status: 'connected', key: 'zmyslony-klucz' })
  render(<App />)
  fireEvent.click(screen.getByRole('link', { name: '← Lista meczów' }))
  fireEvent.click(await screen.findByRole('link', { name: 'Połączenie z AI' }))
  expect(await screen.findByRole('button', { name: 'Rozłącz' })).toBeInTheDocument()
})

test('problem z logowaniem znika po kolejnej próbie', async () => {
  disconnect('refused')
  const openPage = vi.fn()
  render(
    <AiScreen
      unsavedRef={{ current: null }}
      unsavedRivalRef={{ current: null }}
      openPage={openPage}
    />,
  )
  expect(screen.getByRole('alert')).toHaveTextContent(/wygasł albo został już użyty/)

  fireEvent.click(screen.getByRole('button', { name: 'Połącz z OpenRouter' }))
  await vi.waitFor(() => expect(openPage).toHaveBeenCalledOnce())
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})
