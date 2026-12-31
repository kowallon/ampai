import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Rival } from './rival'

/**
 * A separate database, because a new version of the main one would stop saving matches in a tab
 * that still has the previous version of the app open.
 */
const DATABASE_NAME = 'ampai-rivals'

interface RivalSchema extends DBSchema {
  rivals: { key: string; value: Rival }
}

/** Adds the rival or replaces the saved one with the same id. Rejects when it cannot be saved. */
export async function saveRival(rival: Rival): Promise<void> {
  await withDatabase((database) => database.put('rivals', rival))
}

export function loadRival(id: string): Promise<Rival | undefined> {
  return withDatabase((database) => database.get('rivals', id))
}

export function listRivals(): Promise<Rival[]> {
  return withDatabase((database) => database.getAll('rivals'))
}

export function deleteRival(id: string): Promise<void> {
  return withDatabase((database) => database.delete('rivals', id))
}

async function withDatabase<Result>(
  run: (database: IDBPDatabase<RivalSchema>) => Promise<Result>,
): Promise<Result> {
  const database = await openDB<RivalSchema>(DATABASE_NAME, 1, {
    upgrade: (created) => {
      created.createObjectStore('rivals', { keyPath: 'id' })
    },
  })
  try {
    return await run(database)
  } finally {
    database.close()
  }
}
