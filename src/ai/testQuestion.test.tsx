import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { disconnect, getConnection, setConnection } from './openRouterConnection'

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  history.replaceState(null, '', '/#ai')
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  setConnection({ status: 'connected', key: 'zmyslony-klucz' })
})

afterEach(() => {
  vi.unstubAllGlobals()
  act(() => disconnect())
})

const button = () => screen.getByRole('button', { name: 'Wyślij próbne zdanie' })

function completion(content: string) {
  return new Response(
    JSON.stringify({
      model: 'firma/model',
      choices: [{ message: { content } }],
      usage: { prompt_tokens: 12, completion_tokens: 80 },
    }),
  )
}

test('bez połączenia nie można wysłać zdania', () => {
  disconnect()
  render(<App />)
  expect(screen.queryByRole('button', { name: 'Wyślij próbne zdanie' })).not.toBeInTheDocument()
})

test('przycisk czeka na odpowiedź, a potem widać tekst, model i tokeny', async () => {
  let respond: (response: Response) => void = () => {}
  fetchMock.mockReturnValue(new Promise((resolve) => (respond = resolve)))
  render(<App />)
  expect(fetchMock).not.toHaveBeenCalled()
  fireEvent.click(button())

  expect(button()).toBeDisabled()
  expect(screen.getByText(/Model odpowiada/)).toBeInTheDocument()

  respond(completion('To <b>wznowienie</b> gry.'))
  // The tags are visible, so the text was not treated as HTML.
  expect(await screen.findByText('To <b>wznowienie</b> gry.')).toBeInTheDocument()
  expect(screen.getByText(/firma\/model/)).toHaveTextContent(
    /Tokeny pytania: 12, tokeny odpowiedzi: 80/,
  )
  expect(button()).toBeEnabled()
  expect(fetchMock).toHaveBeenCalledOnce()
})

test('wyczerpany limit daje komunikat i nie rozłącza, a kolejna próba go usuwa', async () => {
  fetchMock.mockResolvedValueOnce(new Response('{}', { status: 429 }))
  render(<App />)
  fireEvent.click(button())
  expect(await screen.findByRole('alert')).toHaveTextContent(/limit konta/i)
  expect(getConnection().status).toBe('connected')

  fetchMock.mockResolvedValueOnce(completion('Gotowe.'))
  fireEvent.click(button())
  expect(await screen.findByText('Gotowe.')).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('przeciążony model prosi o ponowienie za kilka sekund i nie mówi o limicie', async () => {
  const error = { code: 429, metadata: { limit_source: 'upstream_provider_shared_pool' } }
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ error }), { status: 429 }))
  render(<App />)
  fireEvent.click(button())

  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent(/przeciążony.*za kilka sekund/i)
  expect(alert).not.toHaveTextContent(/limit/i)
  expect(button()).toBeEnabled()
})

test('wygasły klucz rozłącza i proponuje nowe połączenie', async () => {
  fetchMock.mockResolvedValue(new Response('{}', { status: 401 }))
  render(<App />)
  fireEvent.click(button())

  expect(await screen.findByRole('alert')).toHaveTextContent(/klucz wygasł/i)
  expect(screen.getByRole('button', { name: 'Połącz z OpenRouter' })).toBeEnabled()
  expect(getConnection()).toEqual({ status: 'disconnected', problem: 'expired' })
})

test('spóźniona odmowa starego klucza nie usuwa nowego', async () => {
  let respond: (response: Response) => void = () => {}
  fetchMock.mockReturnValue(new Promise((resolve) => (respond = resolve)))
  render(<App />)
  fireEvent.click(button())
  act(() => setConnection({ status: 'connected', key: 'nowy-klucz' }))
  await act(async () => respond(new Response('{}', { status: 401 })))

  await vi.waitFor(() => expect(button()).toBeEnabled())
  expect(getConnection()).toEqual({ status: 'connected', key: 'nowy-klucz' })
})
