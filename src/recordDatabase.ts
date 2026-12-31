import { openDB, type IDBPDatabase } from 'idb'

/** A small database with one kind of data. Every kind has its own, with its own version. */
export function createRecordDatabase<Value extends { id: string }>(
  databaseName: string,
  storeName: string,
) {
  async function withDatabase<Result>(
    run: (database: IDBPDatabase) => Promise<Result>,
  ): Promise<Result> {
    const database = await openDB(databaseName, 1, {
      upgrade: (created) => {
        created.createObjectStore(storeName, { keyPath: 'id' })
      },
    })
    try {
      return await run(database)
    } finally {
      database.close()
    }
  }

  return {
    /** Adds the record or replaces the one with the same id. Rejects when it cannot be saved. */
    save: async (value: Value): Promise<void> => {
      await withDatabase((database) => database.put(storeName, value))
    },
    load: (id: string): Promise<Value | undefined> =>
      withDatabase((database) => database.get(storeName, id)),
    list: (): Promise<Value[]> => withDatabase((database) => database.getAll(storeName)),
    remove: (id: string): Promise<void> =>
      withDatabase((database) => database.delete(storeName, id)),
  }
}
