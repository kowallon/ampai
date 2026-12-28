import { useEffect, useRef, useState } from 'react'
import { createMatch, type Match } from './match/match'
import { matchAddress, useOpenMatchId } from './match/matchAddress'
import { getToday } from './match/matchLabels'
import { MatchList } from './match/MatchList'
import { MatchScreen } from './match/MatchScreen'
import { canSaveMatches } from './match/matchStore'

export function App() {
  const openMatchId = useOpenMatchId()
  const unsavedRef = useRef<Match | null>(null)
  const [isStorageBlocked, setIsStorageBlocked] = useState(false)

  useEffect(() => {
    void canSaveMatches().then((canSave) => setIsStorageBlocked(!canSave))
  }, [])

  const createAndOpen = () => {
    const match = createMatch(crypto.randomUUID(), getToday())
    // The match screen saves it, and opens it even when saving is impossible.
    unsavedRef.current = match
    location.hash = matchAddress(match.id)
  }

  return (
    <main>
      <h1>AmpAi</h1>

      {isStorageBlocked && (
        <p className="error" role="alert">
          Ta przeglądarka nie pozwala zapisać danych: pamięć jest zablokowana albo pełna. Możesz
          oglądać nagranie, ale wpisane dane znikną po zamknięciu strony. Zwolnij miejsce, wyjdź z
          trybu prywatnego albo użyj innej przeglądarki.
        </p>
      )}

      {openMatchId ? (
        <MatchScreen key={openMatchId} id={openMatchId} unsavedRef={unsavedRef} />
      ) : (
        <>
          <p>Analiza meczów ampfutbolu dla trenerów. Pierwsza wersja jest w budowie.</p>
          <MatchList onCreate={createAndOpen} />
        </>
      )}
    </main>
  )
}
