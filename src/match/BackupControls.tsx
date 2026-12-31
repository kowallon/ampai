import { BackupButton, type BackupKind } from '../BackupButton'
import { loadBackup, needsBackup, rememberBackup } from './backupStore'
import type { Match } from './match'
import { downloadMatchFile } from './matchFile'
import { formatDate, formatMatchTitle } from './matchLabels'

const MATCH_BACKUP: BackupKind<Match> = {
  loadBackup,
  rememberBackup,
  needsBackup,
  download: downloadMatchFile,
}

type BackupControlsProps = { match: Match; label?: string }

export function BackupControls({ match, label = 'Pobierz plik' }: BackupControlsProps) {
  return (
    <BackupButton
      kind={MATCH_BACKUP}
      value={match}
      label={label}
      title={`${formatMatchTitle(match)}, ${formatDate(match.date)}`}
    />
  )
}
