const LOGIN_PAGE = 'https://openrouter.ai/auth'

/** Holds only the secret of a login in progress, never the key to the coach's account. */
export const LOGIN_KEY = 'ampai-openrouter-login'

/** Waits in this tab until the coach comes back from the login page. */
export type PendingLogin = {
  /** PKCE secret. OpenRouter gets only its hash now, and the secret itself in exchange for the key. */
  verifier: string
  /** Comes back in the address, and proves that the login was started in this tab. */
  state: string
}

/**
 * Remembers a new login and returns the address of the OpenRouter page to open.
 * Rejects when the browser blocks storage, because the login could not be finished then.
 */
export async function prepareLogin(callbackUrl: string): Promise<string> {
  const login: PendingLogin = { verifier: randomText(), state: randomText() }
  const address = loginAddress(callbackUrl, await hashVerifier(login.verifier), login.state)
  sessionStorage.setItem(LOGIN_KEY, JSON.stringify(login))
  return address
}

export function loginAddress(callbackUrl: string, challenge: string, state: string): string {
  const address = new URL(LOGIN_PAGE)
  address.search = new URLSearchParams({
    callback_url: callbackUrl,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state,
    // Suggestions that the coach can change. They limit the loss if the key leaks.
    key_label: 'AmpAi',
    limit: '1',
    expiration: '1-day',
  }).toString()
  return address.href
}

/** The "S256" method from RFC 7636. */
export async function hashVerifier(verifier: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  return toBase64Url(new Uint8Array(hash))
}

function randomText(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)))
}

/** Base64 without the characters that have a meaning of their own in an address. */
function toBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
}
