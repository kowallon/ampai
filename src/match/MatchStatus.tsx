import type { SaveStatus } from '../useSavedRecord'

/** Shown instead of a match that is still loading or cannot be opened. */
export function LoadMessage({ problem }: { problem: 'missing' | 'failed' | null }) {
  if (!problem) return <p role="status">Otwieranie meczu…</p>
  return (
    <p className="error" role="alert">
      {problem === 'missing'
        ? 'Tego meczu nie ma w tej przeglądarce. Mógł zostać usunięty.'
        : 'Nie udało się odczytać meczu. Odśwież stronę i spróbuj ponownie.'}
    </p>
  )
}

export function SaveMessage({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  if (status === 'failed') {
    return (
      <p className="error no-print" role="alert">
        Nie udało się zapisać zmian. Są tylko na tym ekranie i znikną po zamknięciu strony.{' '}
        <button type="button" onClick={onRetry}>
          Zapisz ponownie
        </button>
      </p>
    )
  }
  return (
    <p className="save-status no-print" role="status">
      {status === 'saving' && 'Zapisywanie…'}
      {status === 'saved' && 'Zapisano'}
    </p>
  )
}
