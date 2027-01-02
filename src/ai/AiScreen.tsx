import { useState } from 'react'
import { matchAddress, rivalAddress } from '../match/matchAddress'
import type { UnsavedMatchRef } from '../match/useSavedMatch'
import type { UnsavedRivalRef } from '../setPieces/useRivals'
import { disconnect, useConnection, type ConnectionProblem } from './openRouterConnection'
import { prepareLogin } from './openRouterLogin'
import { TestQuestion } from './TestQuestion'

type AiScreenProps = {
  unsavedRef: UnsavedMatchRef
  unsavedRivalRef: UnsavedRivalRef
  /** Replaced in tests, because jsdom cannot leave the page. */
  openPage?: (address: string) => void
}

type LoginProblem = { kind: 'unsaved'; address: string } | { kind: 'failed' }

const CONNECTION_PROBLEMS: Record<ConnectionProblem, string> = {
  denied: 'Logowanie nie zostało dokończone, więc AmpAi nie ma dostępu do konta.',
  unknown:
    'Nie udało się potwierdzić, że logowanie zaczęło się w tej karcie. Połącz się jeszcze raz.',
  refused:
    'OpenRouter odrzucił kod logowania, na przykład dlatego, że wygasł albo został już użyty. Połącz się jeszcze raz.',
  expired: 'Klucz wygasł albo został skasowany. Połącz się jeszcze raz.',
  offline: 'OpenRouter nie odpowiada. Sprawdź internet i połącz się jeszcze raz.',
  failed: 'OpenRouter nie wydał klucza. Spróbuj ponownie za chwilę.',
}

/** Connects the coach's own AI account. Everything else in the app works without it. */
export function AiScreen({ unsavedRef, unsavedRivalRef, openPage = leaveTo }: AiScreenProps) {
  const [problem, setProblem] = useState<LoginProblem | null>(null)
  const connection = useConnection()

  const connect = async () => {
    disconnect()
    // Leaving the page would lose changes that exist only in its memory.
    const unsavedAddress = unsavedRef.current
      ? matchAddress(unsavedRef.current.id)
      : unsavedRivalRef.current
        ? rivalAddress(unsavedRivalRef.current.id)
        : null
    if (unsavedAddress) {
      setProblem({ kind: 'unsaved', address: unsavedAddress })
      return
    }

    setProblem(null)
    try {
      openPage(await prepareLogin(callbackUrl()))
    } catch {
      setProblem({ kind: 'failed' })
    }
  }

  return (
    <>
      <a href="#">← Lista meczów</a>

      <section className="card" aria-labelledby="ai-heading">
        <h2 id="ai-heading">Połączenie z AI</h2>
        <p>
          AI jest dodatkiem. Zapisywanie akcji, raporty i mapy działają bez niego i bez logowania.
        </p>
        <ul>
          <li>
            Łączysz własne konto{' '}
            <a href="https://openrouter.ai/" target="_blank" rel="noreferrer">
              OpenRouter
            </a>
            , które daje dostęp do modeli wielu firm. Ewentualny koszt obciąża to konto, ale AmpAi
            używa darmowego modelu.
          </li>
          <li>Na razie AmpAi wysyła tylko jedno próbne zdanie. Danych meczu nie wysyła.</li>
          <li>
            Na stronie OpenRouter tworzysz klucz dla AmpAi. Proponujemy ważność 1 dzień i limit 1
            USD.
          </li>
          <li>Po odświeżeniu lub zamknięciu strony trzeba połączyć się ponownie.</li>
          <li>
            Ani to, ani „Rozłącz” nie kasuje klucza na Twoim koncie. Możesz go skasować na{' '}
            <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noreferrer">
              liście kluczy
            </a>
            .
          </li>
        </ul>
        <div className="controls">
          {connection.status === 'connected' ? (
            <button type="button" onClick={() => disconnect()}>
              Rozłącz
            </button>
          ) : (
            <button
              type="button"
              className="primary"
              disabled={connection.status === 'connecting'}
              onClick={() => void connect()}
            >
              Połącz z OpenRouter
            </button>
          )}
          <span role="status">
            {connection.status === 'connected' && 'Połączono z OpenRouter.'}
            {connection.status === 'connecting' && 'Łączenie…'}
          </span>
        </div>
        {connection.status === 'connected' && <TestQuestion apiKey={connection.key} />}
        {connection.status === 'disconnected' && connection.problem && (
          <p className="error" role="alert">
            {CONNECTION_PROBLEMS[connection.problem]} Reszta AmpAi działa bez AI.
          </p>
        )}
        {problem?.kind === 'unsaved' && (
          <p className="error" role="alert">
            Nie wszystkie zmiany są zapisane, a przejście do logowania by je usunęło.{' '}
            <a href={problem.address}>Otwórz niezapisaną analizę</a>, poczekaj na zapis albo pobierz
            plik z kopią i spróbuj ponownie.
          </p>
        )}
        {problem?.kind === 'failed' && (
          <p className="error" role="alert">
            Nie udało się rozpocząć logowania. Przeglądarka prawdopodobnie blokuje pamięć tej
            strony. Zmień to w jej ustawieniach albo użyj innej przeglądarki. Reszta AmpAi działa
            bez AI.
          </p>
        )}
      </section>
    </>
  )
}

/** Names the file, because OpenRouter cuts off a final "/", and the app does not open at "/ampai". */
function callbackUrl(): string {
  return new URL(`${import.meta.env.BASE_URL}index.html`, location.origin).href
}

function leaveTo(address: string) {
  location.assign(address)
}
