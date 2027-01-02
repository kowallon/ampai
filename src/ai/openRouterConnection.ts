import { useSyncExternalStore } from 'react'

export type ConnectionProblem =
  /** The coach came back without a permission. */
  | 'denied'
  /** The login was not started in this tab, or its secret is gone. */
  | 'unknown'
  /** OpenRouter refused the code, e.g. because it is old or already used. */
  | 'refused'
  /** The key worked before, but OpenRouter does not accept it any more. */
  | 'expired'
  | 'offline'
  | 'failed'

export type Connection =
  | { status: 'disconnected'; problem: ConnectionProblem | null }
  | { status: 'connecting' }
  | { status: 'connected'; key: string }

// The key lives only in this variable, so it is gone after refreshing the page.
// It must never be saved, put in an address or logged.
let connection: Connection = { status: 'disconnected', problem: null }
const listeners = new Set<() => void>()

export function getConnection(): Connection {
  return connection
}

export function setConnection(next: Connection): void {
  connection = next
  listeners.forEach((listener) => listener())
}

/** Forgets the key. It still exists on the coach's account. */
export function disconnect(problem: ConnectionProblem | null = null): void {
  setConnection({ status: 'disconnected', problem })
}

export function useConnection(): Connection {
  return useSyncExternalStore(subscribe, getConnection)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
