import { MATCH_FORMAT_VERSION, type Match } from './match'

/** Version 1 had no events. */
type MatchV1 = Omit<Match, 'formatVersion' | 'events'> & { formatVersion: 1 }

/** Any version that may still be in the coach's browser. */
export type SavedMatch = Match | MatchV1

/** Converts a saved match to the current version, without changing the saved one. */
export function upgradeMatch(saved: SavedMatch): Match {
  if (saved.formatVersion === MATCH_FORMAT_VERSION) return saved
  return { ...saved, formatVersion: MATCH_FORMAT_VERSION, events: [] }
}
