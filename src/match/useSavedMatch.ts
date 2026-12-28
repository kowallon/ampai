import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { Match } from './match'
import { loadMatch, saveMatch } from './matchStore'

export type SaveStatus = 'unchanged' | 'saving' | 'saved' | 'failed'

/** The newest version of a match that is not in the database yet, or null. */
export type UnsavedMatchRef = RefObject<Match | null>

/**
 * Reads a match and saves it after every change.
 * The unsaved version belongs to the whole app, so it survives leaving the match screen.
 */
export function useSavedMatch(id: string, unsavedRef: UnsavedMatchRef) {
  const matchRef = useRef<Match | null>(null)
  const [match, setMatch] = useState<Match | null>(null)
  const [loadProblem, setLoadProblem] = useState<'missing' | 'failed' | null>(null)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('unchanged')

  const save = useCallback(
    (next: Match) => {
      matchRef.current = next
      unsavedRef.current = next
      setMatch(next)
      setSaveStatus('saving')
      saveMatch(next).then(
        () => {
          // Only the newest save may report the result.
          if (unsavedRef.current === next) unsavedRef.current = null
          if (matchRef.current === next) setSaveStatus('saved')
        },
        () => {
          if (matchRef.current === next) setSaveStatus('failed')
        },
      )
    },
    [unsavedRef],
  )

  useEffect(() => {
    if (unsavedRef.current?.id === id) {
      save(unsavedRef.current)
      return
    }

    let cancelled = false
    loadMatch(id).then(
      (loaded) => {
        if (cancelled) return
        matchRef.current = loaded ?? null
        setMatch(loaded ?? null)
        setLoadProblem(loaded ? null : 'missing')
      },
      () => {
        if (!cancelled) setLoadProblem('failed')
      },
    )
    return () => {
      cancelled = true
    }
  }, [id, save, unsavedRef])

  const change = useCallback(
    (update: (match: Match) => Match) => {
      if (matchRef.current) save(update(matchRef.current))
    },
    [save],
  )

  return { match, loadProblem, saveStatus, change }
}
