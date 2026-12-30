import { useEffect, useState } from 'react'
import type { Match } from '../match/match'
import { listMatches } from '../match/matchStore'
import type { UnsavedMatchRef } from '../match/useSavedMatch'

/** All matches, with the newest version of the one that is still being saved. Null while loading. */
export function useMatches(unsavedRef: UnsavedMatchRef) {
  const [matches, setMatches] = useState<Match[] | null>(null)
  const [hasFailed, setHasFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    // Read first: the save may finish while the list is loading, and the list may still be older.
    const unsaved = unsavedRef.current
    listMatches().then(
      (saved) => {
        if (!cancelled) setMatches(unsaved ? putMatch(saved, unsaved) : saved)
      },
      () => {
        if (!cancelled) setHasFailed(true)
      },
    )
    return () => {
      cancelled = true
    }
  }, [unsavedRef])

  return { matches, hasFailed }
}

function putMatch(matches: Match[], changed: Match): Match[] {
  return [changed, ...matches.filter(({ id }) => id !== changed.id)]
}
