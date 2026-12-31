import { createRecordDatabase } from '../recordDatabase'
import type { Rival } from './rival'

/**
 * A separate database, because a new version of the main one would stop saving matches in a tab
 * that still has the previous version of the app open.
 */
const rivals = createRecordDatabase<Rival>('ampai-rivals', 'rivals')

/** Adds the rival or replaces the saved one with the same id. Rejects when it cannot be saved. */
export const saveRival = rivals.save
export const loadRival = rivals.load
export const listRivals = rivals.list
export const deleteRival = rivals.remove
