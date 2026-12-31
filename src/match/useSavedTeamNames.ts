import { useEffect, useState } from 'react'
import { listMatches } from './matchStore'
import { getTeamNames } from './teamNames'

/** Names to suggest. The match being edited would suggest what the coach is just typing. */
export function useSavedTeamNames(exceptMatchId?: string): string[] {
  const [names, setNames] = useState<string[]>([])

  useEffect(() => {
    let cancelled = false
    listMatches().then(
      (matches) => {
        if (!cancelled) setNames(getTeamNames(matches.filter(({ id }) => id !== exceptMatchId)))
      },
      // Suggestions are only a help, so without them the form simply works as before.
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [exceptMatchId])

  return names
}
