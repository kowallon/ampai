import { BackupButton, type BackupKind } from '../BackupButton'
import type { Rival } from './rival'
import { loadRivalBackup, needsRivalBackup, rememberRivalBackup } from './rivalBackupStore'
import { downloadRivalFile } from './rivalFile'

const RIVAL_BACKUP: BackupKind<Rival> = {
  loadBackup: loadRivalBackup,
  rememberBackup: rememberRivalBackup,
  needsBackup: needsRivalBackup,
  download: downloadRivalFile,
}

export function RivalBackup({ rival }: { rival: Rival }) {
  return (
    <BackupButton
      kind={RIVAL_BACKUP}
      value={rival}
      label="Pobierz plik"
      title={`stałe fragmenty, ${rival.name}`}
    />
  )
}
