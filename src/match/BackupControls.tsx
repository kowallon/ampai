import { useEffect, useState } from 'react'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import { loadBackup, needsBackup, rememberBackup } from './backupStore'
import type { Match } from './match'
import { downloadMatchFile } from './matchFile'
import { formatDate, formatMatchTitle } from './matchLabels'

type BackupControlsProps = { match: Match; label?: string }

/** Downloads the match and reminds about changes that are not in the last downloaded file. */
export function BackupControls({ match, label = 'Pobierz plik' }: BackupControlsProps) {
  const { id } = match
  /** Undefined while it is loading, so the reminder does not flash; null means "no copy yet". */
  const [backup, setBackup] = useState<Match | null | undefined>(undefined)
  const [isDownloaded, setIsDownloaded] = useState(false)
  const isReminding = backup !== undefined && needsBackup(match, backup)

  useEffect(() => {
    let cancelled = false
    const show = (loaded: Match | null) => {
      // A download may have been quicker, and it is newer.
      if (!cancelled) setBackup((current) => (current === undefined ? loaded : current))
    }
    loadBackup(id).then(show, () => show(null))
    return () => {
      cancelled = true
    }
  }, [id])

  const download = () => {
    downloadMatchFile(match)
    setBackup(match)
    setIsDownloaded(true)
    // When it cannot be remembered, the reminder only comes back after opening the match again.
    rememberBackup(match).catch(() => {})
  }

  return (
    <div className="backup">
      {isReminding && <span className="backup-reminder">Zmiany bez kopii w pliku</span>}
      <button
        type="button"
        aria-label={`${label}: ${formatMatchTitle(match)}, ${formatDate(match.date)}`}
        onClick={(event) => {
          download()
          releaseFocusAfterMouseClick(event)
        }}
      >
        {label}
      </button>
      {isDownloaded && !isReminding && (
        <p className="backup-note" role="status">
          Pobrano kopię. Są w niej nazwy drużyn, numery zawodników i Twoje notatki, więc uważaj,
          komu ją wysyłasz.
        </p>
      )}
    </div>
  )
}
