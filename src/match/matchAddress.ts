import { useSyncExternalStore } from 'react'

const PREFIX = '#mecz='
const REPORT_SUFFIX = '/raport'
const TEAM_PREFIX = '#druzyna='
const RIVAL_PREFIX = '#rywal='
export const AI_ADDRESS = '#ai'

export type OpenScreen =
  | { screen: 'match' | 'report'; id: string }
  | { screen: 'rival'; id: string }
  | { screen: 'team'; name: string }
  | { screen: 'ai' }

/** The open screen is kept in the address, so refreshing and the Back button work. */
export function useOpenScreen(): OpenScreen | null {
  // React compares snapshots, and a new object every time would never be equal.
  return parseAddress(useSyncExternalStore(subscribe, () => location.hash))
}

export function matchAddress(id: string): string {
  return PREFIX + id
}

export function reportAddress(id: string): string {
  return matchAddress(id) + REPORT_SUFFIX
}

export function teamAddress(name: string): string {
  return TEAM_PREFIX + encodeURIComponent(name)
}

/** By id, not by name, so the address stays the same when the name is corrected. */
export function rivalAddress(id: string): string {
  return RIVAL_PREFIX + id
}

export function parseAddress(hash: string): OpenScreen | null {
  if (hash === AI_ADDRESS) return { screen: 'ai' }
  if (hash.startsWith(TEAM_PREFIX)) return parseTeamAddress(hash)
  if (hash.startsWith(RIVAL_PREFIX)) {
    const id = hash.slice(RIVAL_PREFIX.length)
    return id ? { screen: 'rival', id } : null
  }
  if (!hash.startsWith(PREFIX)) return null
  const isReport = hash.endsWith(REPORT_SUFFIX)
  const id = hash.slice(PREFIX.length, isReport ? -REPORT_SUFFIX.length : undefined)
  return id ? { id, screen: isReport ? 'report' : 'match' } : null
}

function parseTeamAddress(hash: string): OpenScreen | null {
  try {
    const name = decodeURIComponent(hash.slice(TEAM_PREFIX.length))
    return name ? { screen: 'team', name } : null
  } catch {
    // Somebody has cut or changed the address, and a lonely "%" cannot be decoded.
    return null
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}
