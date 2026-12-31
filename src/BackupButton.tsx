import { useEffect, useState } from 'react'
import { releaseFocusAfterMouseClick } from './player/releaseFocus'

/** How copies of one kind of data work. Must be the same object every time. */
export type BackupKind<Value> = {
  loadBackup: (id: string) => Promise<Value | null>
  rememberBackup: (value: Value) => Promise<void>
  needsBackup: (value: Value, backup: Value | null) => boolean
  download: (value: Value) => void
}

type BackupButtonProps<Value> = {
  kind: BackupKind<Value>
  value: Value
  label: string
  /** Says of what the copy is, e.g. which match. */
  title: string
}

/** Downloads a file and reminds about changes that are not in the last downloaded one. */
export function BackupButton<Value extends { id: string }>({
  kind,
  value,
  label,
  title,
}: BackupButtonProps<Value>) {
  const { id } = value
  /** Undefined while it is loading, so the reminder does not flash; null means "no copy yet". */
  const [backup, setBackup] = useState<Value | null | undefined>(undefined)
  const [isDownloaded, setIsDownloaded] = useState(false)
  const isReminding = backup !== undefined && kind.needsBackup(value, backup)

  useEffect(() => {
    let cancelled = false
    const show = (loaded: Value | null) => {
      // A download may have been quicker, and it is newer.
      if (!cancelled) setBackup((current) => (current === undefined ? loaded : current))
    }
    kind.loadBackup(id).then(show, () => show(null))
    return () => {
      cancelled = true
    }
  }, [kind, id])

  const download = () => {
    kind.download(value)
    setBackup(value)
    setIsDownloaded(true)
    // When it cannot be remembered, the reminder only comes back after opening the screen again.
    kind.rememberBackup(value).catch(() => {})
  }

  return (
    <div className="backup">
      {isReminding && <span className="backup-reminder">Zmiany bez kopii w pliku</span>}
      <button
        type="button"
        aria-label={`${label}: ${title}`}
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
