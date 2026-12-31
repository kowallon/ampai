import { useEffect, useRef, useState } from 'react'
import { MATCH_IMPORT, RIVAL_IMPORT, type ImportKind } from './importKinds'
import { isSameData } from './match/backupStore'
import type { UnsavedMatchRef } from './match/useSavedMatch'
import { openAnalysisFile } from './openAnalysisFile'
import type { UnsavedRivalRef } from './setPieces/useRivals'
import type { UnsavedRef } from './useSavedRecord'

type ImportFileProps = {
  unsavedRef: UnsavedMatchRef
  unsavedRivalRef: UnsavedRivalRef
  /** Gets the address of the imported match or rival. */
  onImported: (address: string) => void
}

/** Two versions of the same data, already described, so it does not matter of which kind. */
type Conflict = {
  title: string
  current: string
  fromFile: string
  differences: string
  choices: string
  replace: () => void
  keepBoth: () => void
}

/**
 * Opens a match or a rival from a file. The one that is already in the browser is never replaced
 * silently.
 */
export function ImportFile({ unsavedRef, unsavedRivalRef, onImported }: ImportFileProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [conflict, setConflict] = useState<Conflict | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  const show = (texts: { message?: string; problem?: string }) => {
    setConflict(null)
    setMessage(texts.message ?? null)
    setProblem(texts.problem ?? null)
  }

  const save = async <Value extends { id: string }>(
    kind: ImportKind<Value>,
    unsaved: UnsavedRef<Value>,
    value: Value,
  ) => {
    setConflict(null)
    let saved: Value
    try {
      saved = await kind.save(value)
    } catch {
      show({ problem: kind.texts.saveProblem })
      return
    }
    // Otherwise its screen would bring the replaced version back.
    if (unsaved.current?.id === saved.id) unsaved.current = null
    await kind.remember(saved).catch(() => {})
    onImported(kind.getAddress(saved.id))
  }

  const add = async <Value extends { id: string }>(
    kind: ImportKind<Value>,
    unsaved: UnsavedRef<Value>,
    fromFile: Value,
  ) => {
    let current: Value | undefined
    try {
      const newest = unsaved.current
      current = newest?.id === fromFile.id ? newest : await kind.load(fromFile.id)
    } catch {
      show({ problem: kind.texts.loadProblem })
      return
    }

    // The same data is also saved, because it may be only in the memory of this page.
    if (!current || isSameData(current, fromFile)) {
      await save(kind, unsaved, fromFile)
      return
    }
    const inBrowser = current
    setConflict({
      title: kind.texts.conflict,
      current: kind.describe(inBrowser),
      fromFile: kind.describe(fromFile),
      differences: kind.parts
        .filter(([part]) => !isSameData(inBrowser[part], fromFile[part]))
        .map(([, label]) => label)
        .join(', '),
      choices: kind.texts.choices,
      replace: () => void save(kind, unsaved, fromFile),
      keepBoth: () => void save(kind, unsaved, { ...fromFile, id: crypto.randomUUID() }),
    })
  }

  const open = async (file: File) => {
    show({})
    const parsed = await openAnalysisFile(file)
    if ('error' in parsed) {
      show({ problem: parsed.error })
    } else if (parsed.value.kind === 'match') {
      await add(MATCH_IMPORT, unsavedRef, parsed.value.match)
    } else {
      await add(RIVAL_IMPORT, unsavedRivalRef, parsed.value.rival)
    }
  }

  // The whole page takes the file, because missing a small box would open the file in the browser.
  // Without a list of dependencies, so a drop always uses the newest "open".
  useEffect(() => {
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false
    const allow = (event: DragEvent) => {
      if (!hasFiles(event)) return
      event.preventDefault()
      setIsDragging(true)
    }
    const leave = (event: DragEvent) => {
      // Null only when the file leaves the window, not when it moves between elements.
      if (event.relatedTarget === null) setIsDragging(false)
    }
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return
      event.preventDefault()
      setIsDragging(false)
      const [file, ...others] = event.dataTransfer!.files
      if (others.length > 0) {
        show({ problem: 'Wczytaj jeden plik naraz. Zapisane dane się nie zmieniły.' })
      } else if (file) void open(file)
    }
    window.addEventListener('dragover', allow)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', allow)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  })

  return (
    <div className={isDragging ? 'import import-dragging' : 'import'}>
      <button type="button" onClick={() => inputRef.current?.click()}>
        Wczytaj plik
      </button>{' '}
      <span className="hint">
        {isDragging
          ? 'Upuść plik, aby go otworzyć.'
          : 'albo przeciągnij go na stronę. Otworzy się raport z meczu albo analiza rywala.'}
      </span>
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
        <div className="import-question" role="group" aria-label={conflict.title}>
          <p>
            <strong>{conflict.title}, ale różni się od pliku.</strong>
          </p>
          <dl>
            <dt>W przeglądarce</dt>
            <dd>{conflict.current}</dd>
            <dt>W pliku</dt>
            <dd>{conflict.fromFile}</dd>
            <dt>Co się różni</dt>
            <dd>{conflict.differences}</dd>
          </dl>
          <p>{conflict.choices}</p>
          <div className="confirm">
            <button type="button" className="danger" onClick={conflict.replace}>
              Zastąp
            </button>
            <button type="button" onClick={conflict.keepBoth}>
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
