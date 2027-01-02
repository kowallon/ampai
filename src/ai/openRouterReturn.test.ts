import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { disconnect, getConnection } from './openRouterConnection'
import { LOGIN_KEY } from './openRouterLogin'
import { finishLogin } from './openRouterReturn'

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  disconnect()
  sessionStorage.clear()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function comeBack(address: string, hasSecret = true) {
  history.replaceState(null, '', address)
  if (hasSecret) {
    sessionStorage.setItem(LOGIN_KEY, JSON.stringify({ verifier: 'sekret', state: 'znacznik' }))
  }
}

function answer(body: unknown, status = 200) {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }))
}

// The app itself is always opened at this address.
const AI_SCREEN = import.meta.env.BASE_URL + '#ai'
const RETURN = '/ampai/index.html?code=kod&state=znacznik'

test('poprawny powrót wymienia kod na klucz, który jest tylko w pamięci strony', async () => {
  comeBack(RETURN)
  answer({ key: 'zmyslony-klucz' })
  await finishLogin()

  expect(fetchMock).toHaveBeenCalledOnce()
  const [address, options] = fetchMock.mock.calls[0]!
  expect(address).toBe('https://openrouter.ai/api/v1/auth/keys')
  expect(options?.method).toBe('POST')
  expect(JSON.parse(options?.body as string)).toEqual({
    code: 'kod',
    code_verifier: 'sekret',
    code_challenge_method: 'S256',
  })
  expect(getConnection()).toEqual({ status: 'connected', key: 'zmyslony-klucz' })
  expect(sessionStorage).toHaveLength(0)
  expect(JSON.stringify({ ...localStorage })).not.toContain('zmyslony-klucz')
  expect(location.href).not.toContain('zmyslony-klucz')
})

test('kod znika z adresu, a sekret z karty, zanim przyjdzie odpowiedź', () => {
  comeBack(RETURN)
  fetchMock.mockReturnValue(new Promise(() => {}))
  void finishLogin()

  expect(location.pathname + location.search + location.hash).toBe(AI_SCREEN)
  expect(sessionStorage.getItem(LOGIN_KEY)).toBeNull()
  expect(getConnection()).toEqual({ status: 'connecting' })
})

test.each([
  ['odmowa z opisem błędu', '/ampai/index.html?error=access_denied', true, 'denied'],
  ['powrót bez danych', '/ampai/index.html', true, 'denied'],
  ['zły znacznik', '/ampai/index.html?code=kod&state=obcy', true, 'unknown'],
  ['brak znacznika', '/ampai/index.html?code=kod', true, 'unknown'],
  ['brak sekretu', RETURN, false, 'unknown'],
])('%s: nie ma zapytania, a adres jest czysty', async (_, address, hasSecret, problem) => {
  comeBack(address, hasSecret)
  await finishLogin()

  expect(fetchMock).not.toHaveBeenCalled()
  expect(getConnection()).toEqual({ status: 'disconnected', problem })
  expect(location.pathname + location.search + location.hash).toBe(AI_SCREEN)
  expect(sessionStorage.getItem(LOGIN_KEY)).toBeNull()
})

test.each(['{', '5', '{"state":"znacznik"}'])('zepsuty sekret: %s', async (saved) => {
  comeBack(RETURN, false)
  sessionStorage.setItem(LOGIN_KEY, saved)
  await finishLogin()

  expect(fetchMock).not.toHaveBeenCalled()
  expect(getConnection()).toEqual({ status: 'disconnected', problem: 'unknown' })
})

test('zablokowana pamięć karty daje komunikat, a nie awarię', async () => {
  comeBack(RETURN, false)
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new DOMException('Blocked', 'SecurityError')
  })
  await finishLogin()

  expect(getConnection()).toEqual({ status: 'disconnected', problem: 'unknown' })
  expect(location.search).toBe('')
})

test.each([
  ['zużyty albo stary kod', { error: 'Invalid code' }, 403, 'refused'],
  ['kod w złym formacie', { error: 'Invalid code' }, 400, 'refused'],
  ['awaria serwera', {}, 500, 'failed'],
  ['odpowiedź bez klucza', {}, 200, 'failed'],
  ['klucz innego typu', { key: 5 }, 200, 'failed'],
  ['pusta odpowiedź', null, 200, 'failed'],
])('%s', async (_, body, status, problem) => {
  comeBack(RETURN)
  answer(body, status)
  await finishLogin()
  expect(getConnection()).toEqual({ status: 'disconnected', problem })
})

test('odpowiedź, która nie jest JSON-em', async () => {
  comeBack(RETURN)
  fetchMock.mockResolvedValue(new Response('<html>'))
  await finishLogin()
  expect(getConnection()).toEqual({ status: 'disconnected', problem: 'failed' })
})

test('brak internetu', async () => {
  comeBack(RETURN)
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
  await finishLogin()
  expect(getConnection()).toEqual({ status: 'disconnected', problem: 'offline' })
})

test('zwykłe otwarcie strony niczego nie zmienia', async () => {
  comeBack('/ampai/#mecz=m1', false)
  await finishLogin()
  expect(location.hash).toBe('#mecz=m1')
  expect(getConnection()).toEqual({ status: 'disconnected', problem: null })
})

test('porzucone logowanie nie zabiera trenera z otwartego meczu', async () => {
  comeBack('/ampai/#mecz=m1')
  await finishLogin()
  expect(location.hash).toBe('#mecz=m1')
  expect(sessionStorage.getItem(LOGIN_KEY)).toBeNull()
})
