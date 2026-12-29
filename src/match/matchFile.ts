import { MATCH_FORMAT_VERSION, type Match } from './match'
import type { Parsed } from './matchFields'
import { getTeamName } from './matchLabels'
import { readMatch } from './matchReader'
import { upgradeMatch, type SavedMatch } from './matchUpgrade'

/** Tells our files from other JSON files. The number of the version is inside the match. */
const APPLICATION = 'AmpAi'
/** A whole match takes far less, so e.g. a video chosen by mistake is not even read. */
const MAX_FILE_BYTES = 20_000_000
const MAX_NAME_LENGTH = 40

const NOT_READABLE =
  'Nie udało się odczytać pliku. Jest uszkodzony albo nie jest plikiem analizy z AmpAi. Zapisane mecze się nie zmieniły.'
const TOO_NEW =
  'Ten plik pochodzi z nowszej wersji AmpAi. Odśwież stronę i wczytaj go ponownie. Zapisane mecze się nie zmieniły.'

export function formatMatchFile(match: Match): string {
  return JSON.stringify({ application: APPLICATION, match }, null, 1)
}

/** Reads a file of the current or an older version, or explains why it cannot be opened. */
export function parseMatchFile(text: string): Parsed<Match> {
  try {
    const file = JSON.parse(text) as { application?: unknown; match?: SavedMatch } | null
    const version: unknown = file?.match?.formatVersion
    if (file?.application !== APPLICATION || !Number.isInteger(version)) {
      return { error: NOT_READABLE }
    }
    if (Number(version) > MATCH_FORMAT_VERSION) return { error: TOO_NEW }
    // The type is only a guess until readMatch has checked every field.
    return { value: readMatch(upgradeMatch(file.match!)) }
  } catch {
    return { error: NOT_READABLE }
  }
}

export async function openMatchFile(file: File): Promise<Parsed<Match>> {
  if (file.size > MAX_FILE_BYTES) return { error: NOT_READABLE }
  try {
    return parseMatchFile(await file.text())
  } catch {
    return { error: NOT_READABLE }
  }
}

/** "AmpAi 2026-12-28 Czerwoni – Niebiescy.json" */
export function getMatchFileName(match: Pick<Match, 'date' | 'teams'>): string {
  const [home, away] = (['home', 'away'] as const).map((side) =>
    getTeamName(match, side)
      // Windows does not allow these characters in file names.
      .replace(/[\\/:*?"<>|\p{Cc}]/gu, '-')
      .slice(0, MAX_NAME_LENGTH)
      .trim(),
  )
  return `AmpAi ${match.date} ${home} – ${away}.json`
}

/** The browser saves the file itself and does not say whether the coach has kept it. */
export function downloadMatchFile(match: Match): void {
  const url = URL.createObjectURL(new Blob([formatMatchFile(match)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = getMatchFileName(match)
  link.click()
  // Some browsers start the download a moment after the click.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
