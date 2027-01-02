import { useEffect, useRef, useState } from 'react'
import { AiScreen } from './ai/AiScreen'
import { createMatch, type Match } from './match/match'
import { AI_ADDRESS, matchAddress, useOpenScreen } from './match/matchAddress'
import { getToday } from './match/matchLabels'
import { MatchList } from './match/MatchList'
import { MatchScreen } from './match/MatchScreen'
import { canSaveMatches } from './match/matchStore'
import { ReportScreen } from './match/ReportScreen'
import type { Rival } from './setPieces/rival'
import { RivalList } from './setPieces/RivalList'
import { RivalScreen } from './setPieces/RivalScreen'
import { TeamScreen } from './team/TeamScreen'
import { ThemeSwitch } from './ThemeSwitch'

export function App() {
  const open = useOpenScreen()
  const unsavedRef = useRef<Match | null>(null)
  const unsavedRivalRef = useRef<Rival | null>(null)
  const [isStorageBlocked, setIsStorageBlocked] = useState(false)

  useEffect(() => {
    let cancelled = false
    void canSaveMatches().then((canSave) => {
      if (!cancelled) setIsStorageBlocked(!canSave)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const createAndOpen = () => {
    const match = createMatch(crypto.randomUUID(), getToday())
    // The match screen saves it, and opens it even when saving is impossible.
    unsavedRef.current = match
    location.hash = matchAddress(match.id)
  }

  return (
    <main>
      <header className="app-header">
        <h1>AmpAi</h1>
        <ThemeSwitch />
      </header>

      {isStorageBlocked && (
        <p className="error" role="alert">
          Ta przeglądarka nie pozwala zapisać danych: pamięć jest zablokowana albo pełna. Możesz
          oglądać nagranie, ale wpisane dane znikną po zamknięciu strony. Zwolnij miejsce, wyjdź z
          trybu prywatnego albo użyj innej przeglądarki.
        </p>
      )}

      {open?.screen === 'report' ? (
        <ReportScreen key={open.id} id={open.id} unsavedRef={unsavedRef} />
      ) : open?.screen === 'team' ? (
        <TeamScreen key={open.name} name={open.name} unsavedRef={unsavedRef} />
      ) : open?.screen === 'rival' ? (
        <RivalScreen key={open.id} id={open.id} unsavedRef={unsavedRivalRef} />
      ) : open?.screen === 'ai' ? (
        <AiScreen unsavedRef={unsavedRef} unsavedRivalRef={unsavedRivalRef} />
      ) : open ? (
        <MatchScreen key={open.id} id={open.id} unsavedRef={unsavedRef} />
      ) : (
        <>
          <p>
            Analiza meczów ampfutbolu dla trenerów. Dane są zapisane tylko w tej przeglądarce,
            dlatego po pracy pobierz plik z kopią. Możesz go też wczytać na innym komputerze.
          </p>
          <MatchList
            unsavedRef={unsavedRef}
            unsavedRivalRef={unsavedRivalRef}
            onCreate={createAndOpen}
          />
          <RivalList unsavedRef={unsavedRivalRef} />
          {/* Only here, where no unfinished event could be lost by leaving the screen. */}
          <p>
            <a href={AI_ADDRESS}>Połączenie z AI</a> <span className="hint">(opcjonalne)</span>
          </p>
        </>
      )}
    </main>
  )
}
