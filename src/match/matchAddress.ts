import { useSyncExternalStore } from 'react'

const PREFIX = '#mecz='
const REPORT_SUFFIX = '/raport'

export type OpenMatch = { id: string; screen: 'match' | 'report' }

/** The open match is kept in the address, so refreshing and the Back button work. */
export function useOpenMatch(): OpenMatch | null {
  // React compares snapshots, and a new object every time would never be equal.
  return parseAddress(useSyncExternalStore(subscribe, () => location.hash))
}

export function matchAddress(id: string): string {
  return PREFIX + id
}

export function reportAddress(id: string): string {
  return matchAddress(id) + REPORT_SUFFIX
}

export function parseAddress(hash: string): OpenMatch | null {
  if (!hash.startsWith(PREFIX)) return null
  const isReport = hash.endsWith(REPORT_SUFFIX)
  const id = hash.slice(PREFIX.length, isReport ? -REPORT_SUFFIX.length : undefined)
  return id ? { id, screen: isReport ? 'report' : 'match' } : null
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}
