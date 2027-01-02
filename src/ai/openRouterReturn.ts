import { AI_ADDRESS } from '../match/matchAddress'
import { disconnect, setConnection } from './openRouterConnection'
import { LOGIN_KEY, type PendingLogin } from './openRouterLogin'

const KEY_EXCHANGE = 'https://openrouter.ai/api/v1/auth/keys'
const TIMEOUT_MS = 20_000

/**
 * Finishes the login when the page was opened by coming back from OpenRouter.
 * Call it once, before the first drawing: the code works only once, and everything
 * up to the request happens at once, so the app never sees the code in the address.
 */
export async function finishLogin(): Promise<void> {
  const returned = new URLSearchParams(location.search)
  const code = returned.get('code')
  const isReturn = code !== null || returned.has('error')
  const login = takePendingLogin()
  if (!isReturn && !login) return

  // Without a code the coach may have opened another screen, which should stay open.
  if (isReturn || !location.hash) history.replaceState(null, '', import.meta.env.BASE_URL + AI_ADDRESS)

  // OpenRouter does not send the state back after a refusal, so this goes before checking it.
  if (!code) return disconnect('denied')
  if (!login || returned.get('state') !== login.state) return disconnect('unknown')

  setConnection({ status: 'connecting' })
  await exchangeCode(code, login.verifier)
}

async function exchangeCode(code: string, verifier: string): Promise<void> {
  let response: Response
  try {
    response = await fetch(KEY_EXCHANGE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch {
    return disconnect('offline')
  }
  if (response.status === 400 || response.status === 403) return disconnect('refused')
  if (!response.ok) return disconnect('failed')

  const key = readKey(await response.json().catch(() => null))
  if (key) setConnection({ status: 'connected', key })
  else disconnect('failed')
}

function readKey(answer: unknown): string | null {
  if (typeof answer !== 'object' || answer === null || !('key' in answer)) return null
  return typeof answer.key === 'string' && answer.key ? answer.key : null
}

/** Reads the secret and removes it, because one login may use it only once. */
function takePendingLogin(): PendingLogin | null {
  try {
    const saved = sessionStorage.getItem(LOGIN_KEY)
    sessionStorage.removeItem(LOGIN_KEY)
    const login: unknown = saved && JSON.parse(saved)
    return isPendingLogin(login) ? login : null
  } catch {
    // Blocked storage or changed data: the login cannot be finished.
    return null
  }
}

function isPendingLogin(value: unknown): value is PendingLogin {
  return (
    typeof value === 'object' &&
    value !== null &&
    'verifier' in value &&
    typeof value.verifier === 'string' &&
    'state' in value &&
    typeof value.state === 'string'
  )
}
