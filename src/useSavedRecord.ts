import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

export type SaveStatus = 'unchanged' | 'saving' | 'saved' | 'failed'

export type LoadProblem = 'missing' | 'failed'

/** The newest version that is not in the database yet, or null. */
export type UnsavedRef<Value> = RefObject<Value | null>

/** Where one kind of data is kept. Must be the same object every time. */
export type RecordStore<Value> = {
  load: (id: string) => Promise<Value | undefined>
  save: (value: Value) => Promise<void>
}

/**
 * Reads one record, e.g. a match, and saves it after every change.
 * The unsaved version belongs to the whole app, so it survives leaving the screen.
 */
export function useSavedRecord<Value extends { id: string }>(
  id: string,
  unsavedRef: UnsavedRef<Value>,
  store: RecordStore<Value>,
) {
  const valueRef = useRef<Value | null>(null)
  const [value, setValue] = useState<Value | null>(null)
  const [loadProblem, setLoadProblem] = useState<LoadProblem | null>(null)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('unchanged')

  const save = useCallback(
    (next: Value) => {
      valueRef.current = next
      unsavedRef.current = next
      setValue(next)
      setSaveStatus('saving')
      store.save(next).then(
        () => {
          // Only the newest save may report the result.
          if (unsavedRef.current === next) unsavedRef.current = null
          if (valueRef.current === next) setSaveStatus('saved')
        },
        () => {
          if (valueRef.current === next) setSaveStatus('failed')
        },
      )
    },
    [unsavedRef, store],
  )

  useEffect(() => {
    if (unsavedRef.current?.id === id) {
      save(unsavedRef.current)
      return
    }

    let cancelled = false
    store.load(id).then(
      (loaded) => {
        if (cancelled) return
        valueRef.current = loaded ?? null
        setValue(loaded ?? null)
        setLoadProblem(loaded ? null : 'missing')
      },
      () => {
        if (!cancelled) setLoadProblem('failed')
      },
    )
    return () => {
      cancelled = true
    }
  }, [id, save, unsavedRef, store])

  const change = useCallback(
    (update: (value: Value) => Value) => {
      if (valueRef.current) save(update(valueRef.current))
    },
    [save],
  )

  return { value, loadProblem, saveStatus, change }
}
