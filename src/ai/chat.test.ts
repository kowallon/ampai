import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { askModel } from './chat'

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const COMPLETION = {
  model: 'firma/model',
  choices: [{ message: { role: 'assistant', content: ' To wznowienie gry. ' } }],
  usage: { prompt_tokens: 12, completion_tokens: 80, total_tokens: 92 },
}

function answer(body: unknown, status = 200) {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }))
}

test('pytanie ma klucz tylko w nagłówku i czeka najwyżej 60 sekund', async () => {
  const timeout = vi.spyOn(AbortSignal, 'timeout')
  answer(COMPLETION)
  await askModel('zmyslony-klucz', 'Pytanie?')

  const [address, options] = fetchMock.mock.calls[0]!
  expect(address).toBe('https://openrouter.ai/api/v1/chat/completions')
  expect(new Headers(options?.headers).get('Authorization')).toBe('Bearer zmyslony-klucz')
  expect(options?.body).not.toContain('zmyslony-klucz')
  expect(JSON.parse(options?.body as string)).toEqual({
    model: 'z-ai/glm-5.3:free',
    messages: [{ role: 'user', content: 'Pytanie?' }],
    reasoning: { effort: 'low' },
    provider: { data_collection: 'deny' },
  })
  expect(timeout).toHaveBeenCalledWith(60_000)
})

test('poprawna odpowiedź ma tekst, model i tokeny', async () => {
  answer(COMPLETION)
  expect(await askModel('k', 'p')).toEqual({
    ok: true,
    answer: {
      text: 'To wznowienie gry.',
      model: 'firma/model',
      questionTokens: 12,
      answerTokens: 80,
    },
  })
})

test.each([
  [401, 'key'],
  [402, 'limit'],
  [429, 'limit'],
  [404, 'unavailable'],
  [503, 'unavailable'],
  [408, 'timeout'],
  [500, 'failed'],
])('błąd %i: %s, bez ponawiania', async (status, problem) => {
  answer({ error: { code: status, message: 'x' } }, status)
  expect(await askModel('k', 'p')).toEqual({ ok: false, problem })
  expect(fetchMock).toHaveBeenCalledOnce()
})

test.each([
  ['w całej odpowiedzi', { error: { code: 429, message: 'x' } }],
  ['obok urwanego tekstu', { ...COMPLETION, choices: [{ ...COMPLETION.choices[0], error: { code: 429 } }] }],
])('błąd ze statusem 200 %s', async (_, body) => {
  answer(body)
  expect(await askModel('k', 'p')).toEqual({ ok: false, problem: 'limit' })
})

// The shape of a real answer from 2027-01-02.
const OVERLOADED = {
  code: 429,
  message: 'Provider returned error',
  metadata: { provider_error_code: 'overloaded', limit_source: 'upstream_provider_shared_pool' },
}

test.each([
  ['ze statusem 429', { error: OVERLOADED }, 429],
  ['ze statusem 200', { error: OVERLOADED }, 200],
  ['obok urwanego tekstu', { ...COMPLETION, choices: [{ error: OVERLOADED }] }, 200],
])('przeciążony model to nie limit konta: %s', async (_, body, status) => {
  answer(body, status)
  expect(await askModel('k', 'p')).toEqual({ ok: false, problem: 'overloaded' })
  expect(fetchMock).toHaveBeenCalledOnce()
})

test.each([
  ['limit konta', { error: { code: 429, metadata: { limit_source: 'openrouter_new_account' } } }],
  ['nieznany powód', { error: { code: 429, metadata: { limit_source: 5 } } }],
  ['pusta treść', null],
])('inne błędy 429 zostają limitem: %s', async (_, body) => {
  answer(body, 429)
  expect(await askModel('k', 'p')).toEqual({ ok: false, problem: 'limit' })
})

test('błąd 429 bez JSON-a zostaje limitem', async () => {
  fetchMock.mockResolvedValue(new Response('<html>', { status: 429 }))
  expect(await askModel('k', 'p')).toEqual({ ok: false, problem: 'limit' })
})

test.each([
  ['null', null],
  ['brak wyborów', { ...COMPLETION, choices: [] }],
  ['brak tekstu', { ...COMPLETION, choices: [{ message: { content: null } }] }],
  ['pusty tekst', { ...COMPLETION, choices: [{ message: { content: '  ' } }] }],
  ['brak tokenów', { ...COMPLETION, usage: undefined }],
  ['tokeny jako tekst', { ...COMPLETION, usage: { prompt_tokens: '1', completion_tokens: 2 } }],
])('niepoprawna odpowiedź: %s', async (_, body) => {
  answer(body)
  expect(await askModel('k', 'p')).toEqual({ ok: false, problem: 'failed' })
})

test('odpowiedź, która nie jest JSON-em', async () => {
  fetchMock.mockResolvedValue(new Response('<html>'))
  expect(await askModel('k', 'p')).toEqual({ ok: false, problem: 'failed' })
})

test.each([
  ['brak internetu', new TypeError('Failed to fetch'), 'offline'],
  ['zbyt długie czekanie', new DOMException('x', 'TimeoutError'), 'timeout'],
])('%s', async (_, error, problem) => {
  fetchMock.mockRejectedValue(error)
  expect(await askModel('k', 'p')).toEqual({ ok: false, problem })
})
