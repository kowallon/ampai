import { useEffect, useState } from 'react'
import type { UnsavedRef } from '../useSavedRecord'
import type { Rival } from './rival'
import { listRivals } from './rivalStore'

export type UnsavedRivalRef = UnsavedRef<Rival>

/** All rivals, with the newest version of the one that is still being saved. Null while loading. */
export function useRivals(unsavedRef: UnsavedRivalRef) {
  const [rivals, setRivals] = useState<Rival[] | null>(null)
  const [hasFailed, setHasFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    // Read first: the save may finish while the list is loading, and the list may still be older.
    const unsaved = unsavedRef.current
    const show = (saved: Rival[]) => {
      if (cancelled) return
      const others = saved.filter(({ id }) => id !== unsaved?.id)
      setRivals(
        (unsaved ? [unsaved, ...others] : saved).toSorted((a, b) =>
          a.name.localeCompare(b.name, 'pl'),
        ),
      )
    }
    listRivals().then(show, () => {
      show([])
      if (!cancelled) setHasFailed(true)
    })
    return () => {
      cancelled = true
    }
  }, [unsavedRef])

  return { rivals, hasFailed, setRivals }
}
