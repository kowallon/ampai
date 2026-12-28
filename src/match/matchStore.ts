import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Match } from './match'
import { upgradeMatch, type SavedMatch } from './matchUpgrade'

const DATABASE_NAME = 'ampai'
/** Increase only when adding stores; the shape of a match has its own formatVersion. */
const DATABASE_VERSION = 1

interface AmpAiSchema extends DBSchema {
  matches: { key: string; value: SavedMatch }
}

/** Adds the match or replaces the saved one with the same id. Rejects when it cannot be saved. */
export async function saveMatch(match: Match): Promise<void> {
  await withDatabase((database) => database.put('matches', match))
}

export async function loadMatch(id: string): Promise<Match | undefined> {
  const saved = await withDatabase((database) => database.get('matches', id))
  return saved && upgradeMatch(saved)
}

/** Newest matches first. */
export async function listMatches(): Promise<Match[]> {
  const saved = await withDatabase((database) => database.getAll('matches'))
  return saved.map(upgradeMatch).sort((a, b) => b.date.localeCompare(a.date))
}

export function deleteMatch(id: string): Promise<void> {
  return withDatabase((database) => database.delete('matches', id))
}

/** Tries a real save, because a browser can expose IndexedDB and still refuse to write. */
export async function canSaveMatches(): Promise<boolean> {
  try {
    await withDatabase(async (database) => {
      // One transaction, so the trial match is never visible to other reads.
      const { store, done } = database.transaction('matches', 'readwrite')
      const trial = { id: 'trial-save' } as Match
      await Promise.all([store.put(trial), store.delete(trial.id), done])
    })
    return true
  } catch {
    return false
  }
}

/** Opens the database for one operation, so there is no connection that could go stale. */
async function withDatabase<Result>(
  run: (database: IDBPDatabase<AmpAiSchema>) => Promise<Result>,
): Promise<Result> {
  const database = await openDB<AmpAiSchema>(DATABASE_NAME, DATABASE_VERSION, {
    upgrade: (newDatabase) => {
      newDatabase.createObjectStore('matches', { keyPath: 'id' })
    },
  })
  try {
    return await run(database)
  } finally {
    database.close()
  }
}
