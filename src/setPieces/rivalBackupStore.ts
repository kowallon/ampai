import { isSameData } from '../match/backupStore'
import { createRecordDatabase } from '../recordDatabase'
import { createRival, type Rival } from './rival'

/** What each rival looked like when its file was last downloaded or opened. */
const backups = createRecordDatabase<Rival>('ampai-rival-backups', 'backups')

export const rememberRivalBackup = backups.save
export const forgetRivalBackup = backups.remove

export async function loadRivalBackup(id: string): Promise<Rival | null> {
  return (await backups.load(id)) ?? null
}

/** A rival with nothing more than a name is not worth a reminder. */
export function needsRivalBackup(rival: Rival, backup: Rival | null): boolean {
  return !isSameData(rival, backup ?? createRival(rival.id, rival.name))
}
