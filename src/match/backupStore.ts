import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { createMatch, type Match } from './match'
import { upgradeMatch, type SavedMatch } from './matchUpgrade'

/**
 * Remembers what each match looked like when its file was last downloaded or opened.
 * It is a separate database, because a new version of the main one would stop saving in a tab
 * that still has the previous version of the app open.
 */
const DATABASE_NAME = 'ampai-backups'

interface BackupSchema extends DBSchema {
  backups: { key: string; value: SavedMatch }
}

export async function rememberBackup(match: Match): Promise<void> {
  await withDatabase((database) => database.put('backups', match))
}

export async function loadBackup(id: string): Promise<Match | null> {
  const saved = await withDatabase((database) => database.get('backups', id))
  // Upgraded like the match itself, so a new version of the app is not a change made by the coach.
  return saved ? upgradeMatch(saved) : null
}

export function forgetBackup(id: string): Promise<void> {
  return withDatabase((database) => database.delete('backups', id))
}

/** A new match in which nothing has been filled in is not worth a reminder. */
export function needsBackup(match: Match, backup: Match | null): boolean {
  return !isSameData(match, backup ?? createMatch(match.id, match.date))
}

/** Compares values, not the order of fields, which may differ after reading a file. */
export function isSameData(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const other = new Map(Object.entries(b))
  const entries = Object.entries(a)
  return (
    entries.length === other.size &&
    entries.every(([key, value]) => other.has(key) && isSameData(value, other.get(key)))
  )
}

async function withDatabase<Result>(
  run: (database: IDBPDatabase<BackupSchema>) => Promise<Result>,
): Promise<Result> {
  const database = await openDB<BackupSchema>(DATABASE_NAME, 1, {
    upgrade: (created) => {
      created.createObjectStore('backups', { keyPath: 'id' })
    },
  })
  try {
    return await run(database)
  } finally {
    database.close()
  }
}
