import { useState } from 'react'
import { askModel, type ChatProblem, type ChatResult } from './chat'
import { disconnect, getConnection } from './openRouterConnection'

export const TEST_QUESTION = 'Napisz jednym zdaniem, czym jest rzut rożny.'

const CHAT_PROBLEMS: Record<Exclude<ChatProblem, 'key'>, string> = {
  limit:
    'Limit konta OpenRouter jest wyczerpany albo darmowy model ma teraz za dużo zapytań. Spróbuj później.',
  overloaded: 'Darmowy model jest chwilowo przeciążony. Spróbuj ponownie za kilka sekund.',
  unavailable:
    'Model jest teraz niedostępny. Mogą go też blokować ustawienia prywatności Twojego konta OpenRouter.',
  timeout: 'Model nie odpowiedział na czas. Spróbuj ponownie za chwilę.',
  offline: 'Nie udało się połączyć z OpenRouter. Sprawdź internet i spróbuj ponownie.',
  failed: 'Model nie dał poprawnej odpowiedzi. Spróbuj ponownie za chwilę.',
}

/** Shows that the connection works, without sending anything about a match. */
export function TestQuestion({ apiKey }: { apiKey: string }) {
  const [isAsking, setIsAsking] = useState(false)
  const [result, setResult] = useState<ChatResult | null>(null)

  const ask = async () => {
    setIsAsking(true)
    setResult(null)
    const next = await askModel(apiKey, TEST_QUESTION)
    setIsAsking(false)
    if (next.ok || next.problem !== 'key') {
      setResult(next)
      return
    }
    // In the meantime the coach could have connected again with a new key.
    const connection = getConnection()
    if (connection.status === 'connected' && connection.key === apiKey) disconnect('expired')
  }

  return (
    <>
      <p>Próbne zdanie: „{TEST_QUESTION}”</p>
      <div className="controls">
        <button type="button" className="primary" disabled={isAsking} onClick={() => void ask()}>
          Wyślij próbne zdanie
        </button>
        <span role="status">{isAsking && 'Model odpowiada, to może potrwać do minuty…'}</span>
      </div>
      {result?.ok === false && result.problem !== 'key' && (
        <p className="error" role="alert">
          {CHAT_PROBLEMS[result.problem]}
        </p>
      )}
      {result?.ok && (
        <section aria-label="Odpowiedź modelu">
          <blockquote>{result.answer.text}</blockquote>
          <p className="hint">
            Model: {result.answer.model}. Tokeny pytania: {result.answer.questionTokens}, tokeny
            odpowiedzi: {result.answer.answerTokens}. Odpowiedź może obejmować ukryte „myślenie”
            modelu, więc może mieć więcej tokenów, niż wynika z tekstu.
          </p>
        </section>
      )}
    </>
  )
}
