import {
  downloadFile,
  formatAnalysisFile,
  parseAnalysisFile,
  toFileNamePart,
} from '../analysisFile'
import type { Parsed } from '../match/matchFields'
import { getToday } from '../match/matchLabels'
import { RIVAL_FORMAT_VERSION, type Rival } from './rival'
import { readRival } from './rivalReader'

export function formatRivalFile(rival: Rival): string {
  return formatAnalysisFile('rival', rival)
}

/** When the version grows, older data must be converted here before it is checked. */
export function parseRivalFile(text: string): Parsed<Rival> {
  return parseAnalysisFile(text, 'rival', RIVAL_FORMAT_VERSION, readRival)
}

/** "AmpAi stałe fragmenty Żółci 2026-12-31.json", with the day of the download. */
export function getRivalFileName({ name }: Pick<Rival, 'name'>, today: string): string {
  return `AmpAi stałe fragmenty ${toFileNamePart(name)} ${today}.json`
}

export function downloadRivalFile(rival: Rival): void {
  downloadFile(getRivalFileName(rival, getToday()), formatRivalFile(rival))
}
