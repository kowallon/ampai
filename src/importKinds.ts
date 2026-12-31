import { rememberBackup } from './match/backupStore'
import type { Match } from './match/match'
import { reportAddress, rivalAddress } from './match/matchAddress'
import {
  describeContents,
  formatDate,
  formatMatchTitle,
  MATCH_PART_LABELS,
  toOptions,
} from './match/matchLabels'
import { loadMatch, saveMatch } from './match/matchStore'
import { withFreeName, type Rival } from './setPieces/rival'
import { rememberRivalBackup } from './setPieces/rivalBackupStore'
import { describeRival, RIVAL_PART_LABELS } from './setPieces/rivalLabels'
import { listRivals, loadRival, saveRival } from './setPieces/rivalStore'

/** What importing has to know about one kind of data. */
export type ImportKind<Value extends { id: string }> = {
  load: (id: string) => Promise<Value | undefined>
  /** Rejects when it cannot be saved. Returns what was really saved. */
  save: (value: Value) => Promise<Value>
  remember: (value: Value) => Promise<void>
  /** The screen that opens after importing. */
  getAddress: (id: string) => string
  describe: (value: Value) => string
  /** Parts to compare, with their names. */
  parts: [part: keyof Value, label: string][]
  texts: { conflict: string; saveProblem: string; loadProblem: string; choices: string }
}

export const MATCH_IMPORT: ImportKind<Match> = {
  load: loadMatch,
  save: async (match) => {
    await saveMatch(match)
    return match
  },
  remember: rememberBackup,
  getAddress: reportAddress,
  describe: (match) =>
    `${formatMatchTitle(match)}, ${formatDate(match.date)} (${describeContents(match)})`,
  parts: toOptions(MATCH_PART_LABELS),
  texts: {
    conflict: 'Ten mecz już jest w przeglądarce',
    saveProblem: 'Nie udało się zapisać meczu z pliku. Zapisane mecze się nie zmieniły.',
    loadProblem: 'Nie udało się odczytać zapisanych meczów, więc plik nie został wczytany.',
    choices:
      '„Zastąp” usuwa wersję z przeglądarki. „Zachowaj oba” dodaje mecz z pliku jako osobny.',
  },
}

export const RIVAL_IMPORT: ImportKind<Rival> = {
  load: loadRival,
  save: async (rival) => {
    // Two rivals with one name could not be told apart on the main page.
    const named = withFreeName(rival, await listRivals())
    await saveRival(named)
    return named
  },
  remember: rememberRivalBackup,
  getAddress: rivalAddress,
  describe: (rival) => `${rival.name} (${describeRival(rival)})`,
  parts: toOptions(RIVAL_PART_LABELS),
  texts: {
    conflict: 'Ta analiza rywala już jest w przeglądarce',
    saveProblem: 'Nie udało się zapisać analizy z pliku. Zapisane analizy się nie zmieniły.',
    loadProblem: 'Nie udało się odczytać zapisanych analiz, więc plik nie został wczytany.',
    choices:
      '„Zastąp” usuwa wersję z przeglądarki. „Zachowaj oba” dodaje analizę z pliku jako osobną, z numerem przy nazwie.',
  },
}
