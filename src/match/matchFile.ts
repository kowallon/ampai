import {
  downloadFile,
  formatAnalysisFile,
  parseAnalysisFile,
  toFileNamePart,
} from '../analysisFile'
import { MATCH_FORMAT_VERSION, type Match } from './match'
import type { Parsed } from './matchFields'
import { getTeamName } from './matchLabels'
import { readMatch } from './matchReader'
import { upgradeMatch, type SavedMatch } from './matchUpgrade'

export function formatMatchFile(match: Match): string {
  return formatAnalysisFile('match', match)
}

/** Reads a file of the current or an older version, or explains why it cannot be opened. */
export function parseMatchFile(text: string): Parsed<Match> {
  return parseAnalysisFile(text, 'match', MATCH_FORMAT_VERSION, (saved) =>
    // The type is only a guess until readMatch has checked every field.
    readMatch(upgradeMatch(saved as SavedMatch)),
  )
}

/** "AmpAi 2026-12-28 Czerwoni – Niebiescy.json" */
export function getMatchFileName(match: Pick<Match, 'date' | 'teams'>): string {
  const [home, away] = (['home', 'away'] as const).map((side) =>
    toFileNamePart(getTeamName(match, side)),
  )
  return `AmpAi ${match.date} ${home} – ${away}.json`
}

export function downloadMatchFile(match: Match): void {
  downloadFile(getMatchFileName(match), formatMatchFile(match))
}
