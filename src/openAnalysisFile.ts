import { getFileKind, NOT_READABLE, readFileText } from './analysisFile'
import type { Match } from './match/match'
import type { Parsed } from './match/matchFields'
import { parseMatchFile } from './match/matchFile'
import type { Rival } from './setPieces/rival'
import { parseRivalFile } from './setPieces/rivalFile'

export type OpenedFile = { kind: 'match'; match: Match } | { kind: 'rival'; rival: Rival }

/** Opens a file of either kind; the coach does not have to know which one it is. */
export async function openAnalysisFile(file: File): Promise<Parsed<OpenedFile>> {
  const text = await readFileText(file)
  if (text === null) return { error: NOT_READABLE }
  if (getFileKind(text) === 'rival') {
    const parsed = parseRivalFile(text)
    return 'error' in parsed ? parsed : { value: { kind: 'rival', rival: parsed.value } }
  }
  const parsed = parseMatchFile(text)
  return 'error' in parsed ? parsed : { value: { kind: 'match', match: parsed.value } }
}
