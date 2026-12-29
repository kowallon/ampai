import { useRef, useState } from 'react'
import { isSameData, rememberBackup } from './backupStore'
import type { Match } from './match'
import { openMatchFile } from './matchFile'
import {
  describeContents,
  formatDate,
  formatMatchTitle,
  MATCH_PART_LABELS,
  toOptions,
} from './matchLabels'
import { loadMatch, saveMatch } from './matchStore'
import type { UnsavedMatchRef } from './useSavedMatch'

type ImportMatchProps = {
  unsavedRef: UnsavedMatchRef
  onImported: () => void
}

/** Opens a match from a file. A match that is already in the browser is never replaced silently. */
export function ImportMatch({ unsavedRef, onImported }: ImportMatchProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [conflict, setConflict] = useState<{ fromFile: Match; current: Match } | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const show = (texts: { message?: string; problem?: string }) => {
    setConflict(null)
    setMessage(texts.message ?? null)
    setProblem(texts.problem ?? null)
  }

  const save = async (match: Match) => {
    setConflict(null)
    try {
      await saveMatch(match)
    } catch {
      show({ problem: 'Nie udało się zapisać meczu z pliku. Zapisane mecze się nie zmieniły.' })
      return
    }
    // Otherwise the match screen would bring the replaced version back.
    if (unsavedRef.current?.id === match.id) unsavedRef.current = null
    await rememberBackup(match).catch(() => {})
    show({ message: `Wczytano mecz: ${describeMatch(match)}.` })
    onImported()
  }

  const open = async (file: File) => {
    show({})
    const parsed = await openMatchFile(file)
    if ('error' in parsed) {
      show({ problem: parsed.error })
      return
    }

    const fromFile = parsed.value
    let current: Match | undefined
    try {
      const unsaved = unsavedRef.current
      current = unsaved?.id === fromFile.id ? unsaved : await loadMatch(fromFile.id)
    } catch {
      show({ problem: 'Nie udało się odczytać zapisanych meczów, więc plik nie został wczytany.' })
      return
    }

    if (current && !isSameData(current, fromFile)) setConflict({ fromFile, current })
    // The same match is also saved, because it may be only in the memory of this page.
    else await save(fromFile)
  }

  return (
    <div className="import">
      <button type="button" onClick={() => inputRef.current?.click()}>
        Wczytaj plik
      </button>
      <input
        ref={inputRef}
        type="file"
        accept=".json,application/json"
        aria-label="Plik analizy"
        hidden
        onChange={({ target }) => {
          const file = target.files?.[0]
          if (file) void open(file)
          // Without this, choosing the same file again would do nothing.
          target.value = ''
        }}
      />
      {message && <p role="status">{message}</p>}
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}
      {conflict && (
        <div className="import-question" role="group" aria-label="Ten mecz już jest w przeglądarce">
          <p>
            <strong>Ten mecz już jest w przeglądarce, ale różni się od pliku.</strong>
          </p>
          <dl>
            <dt>W przeglądarce</dt>
            <dd>{describeMatch(conflict.current)}</dd>
            <dt>W pliku</dt>
            <dd>{describeMatch(conflict.fromFile)}</dd>
            <dt>Co się różni</dt>
            <dd>{describeDifferences(conflict.current, conflict.fromFile)}</dd>
          </dl>
          <p>„Zastąp” usuwa wersję z przeglądarki. „Zachowaj oba” dodaje mecz z pliku jako osobny.</p>
          <div className="confirm">
            <button type="button" className="danger" onClick={() => void save(conflict.fromFile)}>
              Zastąp
            </button>
            <button
              type="button"
              onClick={() => void save({ ...conflict.fromFile, id: crypto.randomUUID() })}
            >
              Zachowaj oba
            </button>
            <button
              type="button"
              autoFocus
              onClick={() => show({ message: 'Plik nie został wczytany. Nic się nie zmieniło.' })}
            >
              Anuluj
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function describeDifferences(a: Match, b: Match): string {
  return toOptions(MATCH_PART_LABELS)
    .filter(([part]) => !isSameData(a[part], b[part]))
    .map(([, label]) => label)
    .join(', ')
}

function describeMatch(match: Match): string {
  return `${formatMatchTitle(match)}, ${formatDate(match.date)} (${describeContents(match)})`
}
