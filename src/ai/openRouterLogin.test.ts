import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { hashVerifier, LOGIN_KEY, loginAddress, prepareLogin } from './openRouterLogin'

const CALLBACK = 'https://example.com/ampai/'

beforeEach(() => sessionStorage.clear())
afterEach(() => vi.restoreAllMocks())

test('skrót sekretu zgadza się z wzorcem z RFC 7636', async () => {
  expect(await hashVerifier('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
    'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
  )
})

test('adres logowania prosi o klucz na 1 dzień i do 1 USD', () => {
  const address = new URL(loginAddress(CALLBACK, 'skrot', 'znacznik'))

  expect(address.origin + address.pathname).toBe('https://openrouter.ai/auth')
  expect(Object.fromEntries(address.searchParams)).toEqual({
    callback_url: CALLBACK,
    code_challenge: 'skrot',
    code_challenge_method: 'S256',
    state: 'znacznik',
    key_label: 'AmpAi',
    limit: '1',
    expiration: '1-day',
  })
})

test('sekret zostaje w karcie, a w adresie jest tylko jego skrót', async () => {
  const address = await prepareLogin(CALLBACK)
  const saved = JSON.parse(sessionStorage.getItem(LOGIN_KEY)!)
  const sent = new URL(address).searchParams

  // RFC 7636 requires from 43 to 128 of these characters.
  expect(saved.verifier).toMatch(/^[\w-]{43,128}$/)
  expect(address).not.toContain(saved.verifier)
  expect(sent.get('code_challenge')).toBe(await hashVerifier(saved.verifier))
  expect(sent.get('state')).toBe(saved.state)
})

test('każde logowanie ma nowy sekret i nowy znacznik', async () => {
  await prepareLogin(CALLBACK)
  const first = JSON.parse(sessionStorage.getItem(LOGIN_KEY)!)
  await prepareLogin(CALLBACK)
  const second = JSON.parse(sessionStorage.getItem(LOGIN_KEY)!)

  expect(second.verifier).not.toBe(first.verifier)
  expect(second.state).not.toBe(first.state)
  expect(first.state).not.toBe(first.verifier)
})

test('zablokowana pamięć karty przerywa logowanie', async () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Blocked', 'SecurityError')
  })
  await expect(prepareLogin(CALLBACK)).rejects.toThrow('Blocked')
})
