import { useSavedRecord, type RecordStore, type UnsavedRef } from '../useSavedRecord'
import type { Match } from './match'
import { loadMatch, saveMatch } from './matchStore'

export type UnsavedMatchRef = UnsavedRef<Match>

const MATCH_STORE: RecordStore<Match> = { load: loadMatch, save: saveMatch }

/** Reads a match and saves it after every change. */
export function useSavedMatch(id: string, unsavedRef: UnsavedMatchRef) {
  const { value: match, ...rest } = useSavedRecord(id, unsavedRef, MATCH_STORE)
  return { match, ...rest }
}
