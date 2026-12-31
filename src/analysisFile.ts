import type { Parsed } from './match/matchFields'

/** Tells our files from other JSON files. The number of the version is inside the saved data. */
const APPLICATION = 'AmpAi'
/** A whole analysis takes far less, so e.g. a video chosen by mistake is not even read. */
const MAX_FILE_BYTES = 20_000_000
const MAX_NAME_LENGTH = 40

export const NOT_READABLE =
  'Nie udało się odczytać pliku. Jest uszkodzony albo nie jest plikiem analizy z AmpAi. Zapisane dane się nie zmieniły.'
const TOO_NEW =
  'Ten plik pochodzi z nowszej wersji AmpAi. Odśwież stronę i wczytaj go ponownie. Zapisane dane się nie zmieniły.'

/** The name of the field says what kind of data is in the file. */
export type FileKind = 'match' | 'rival'

export function formatAnalysisFile(kind: FileKind, value: object): string {
  return JSON.stringify({ application: APPLICATION, [kind]: value }, null, 1)
}

/** Null when it is not a file of this app. */
export function getFileKind(text: string): FileKind | null {
  try {
    const file = JSON.parse(text) as Record<string, unknown> | null
    if (file?.application !== APPLICATION) return null
    return file.match ? 'match' : file.rival ? 'rival' : null
  } catch {
    return null
  }
}

/** Reads the current or an older version, or explains why the file cannot be opened. */
export function parseAnalysisFile<Value>(
  text: string,
  kind: FileKind,
  currentVersion: number,
  /** Throws when something in the data is wrong. */
  read: (saved: unknown) => Value,
): Parsed<Value> {
  if (getFileKind(text) !== kind) return { error: NOT_READABLE }
  try {
    const saved = JSON.parse(text)[kind] as { formatVersion?: unknown }
    const version = saved.formatVersion
    if (!Number.isInteger(version)) return { error: NOT_READABLE }
    if (Number(version) > currentVersion) return { error: TOO_NEW }
    return { value: read(saved) }
  } catch {
    return { error: NOT_READABLE }
  }
}

/** Null when the file is too big or cannot be read. */
export async function readFileText(file: File): Promise<string | null> {
  if (file.size > MAX_FILE_BYTES) return null
  try {
    return await file.text()
  } catch {
    return null
  }
}

/** Makes the name of a team safe to use in the name of a file. */
export function toFileNamePart(name: string): string {
  return (
    name
      // Windows does not allow these characters in file names.
      .replace(/[\\/:*?"<>|\p{Cc}]/gu, '-')
      .slice(0, MAX_NAME_LENGTH)
      .trim()
  )
}

/** The browser saves the file itself and does not say whether the coach has kept it. */
export function downloadFile(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  // Some browsers start the download a moment after the click.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
