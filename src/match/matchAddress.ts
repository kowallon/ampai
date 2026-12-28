import { useSyncExternalStore } from 'react'

const PREFIX = '#mecz='

/** The open match is kept in the address, so refreshing and the Back button work. */
export function useOpenMatchId(): string | null {
  return useSyncExternalStore(subscribe, readMatchId)
}

export function matchAddress(id: string): string {
  return PREFIX + id
}

function readMatchId(): string | null {
  return location.hash.startsWith(PREFIX) ? location.hash.slice(PREFIX.length) || null : null
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}
