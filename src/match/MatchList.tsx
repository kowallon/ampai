import { useEffect, useState } from 'react'
import { BackupControls } from './BackupControls'
import { forgetBackup } from './backupStore'
import type { Match } from './match'
import { matchAddress, parseAddress } from './matchAddress'
import { describeContents, formatDate, formatMatchTitle } from './matchLabels'
import { deleteMatch, listMatches } from './matchStore'
import { TeamList } from '../team/TeamList'
import { ImportFile } from '../ImportFile'
import type { UnsavedRivalRef } from '../setPieces/useRivals'
import type { UnsavedMatchRef } from './useSavedMatch'

type MatchListProps = {
  unsavedRef: UnsavedMatchRef
  /** A file may also hold a rival. */
  unsavedRivalRef: UnsavedRivalRef
  onCreate: () => void
}

export function MatchList({ unsavedRef, unsavedRivalRef, onCreate }: MatchListProps) {
  const [matches, setMatches] = useState<Match[] | null>(null)
  const [idToConfirm, setIdToConfirm] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    listMatches().then(
      (loaded) => {
        if (cancelled) return
        setMatches(loaded)
        setProblem(null)
      },
      () => {
        if (!cancelled) setProblem('Nie udało się odczytać zapisanych meczów.')
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  const handleDelete = async (id: string) => {
    setIdToConfirm(null)
    try {
      await deleteMatch(id)
      // Leaving it would do no harm, so the coach does not have to know.
      forgetBackup(id).catch(() => {})
      setMatches((current) => current && current.filter((match) => match.id !== id))
      setProblem(null)
    } catch {
      setProblem('Nie udało się usunąć meczu. Spróbuj ponownie.')
    }
  }

  return (
    <>
      <section className="card" aria-labelledby="matches-heading">
        <div className="heading-row">
          <h2 id="matches-heading">Mecze</h2>
          <button type="button" className="primary" onClick={onCreate}>
            Nowy mecz
          </button>
        </div>
        <ImportFile
          unsavedRef={unsavedRef}
          unsavedRivalRef={unsavedRivalRef}
          onImported={(address) => {
            // Reading the file takes a moment, and the coach may have opened something else.
            if (!parseAddress(location.hash)) location.hash = address
          }}
        />

        {problem && (
          <p className="error" role="alert">
            {problem}
          </p>
        )}
        {matches?.length === 0 && <p>Nie ma jeszcze żadnego meczu.</p>}

        <ul className="match-list">
          {matches?.map((match) => (
            <li key={match.id}>
              <a href={matchAddress(match.id)}>{formatMatchTitle(match)}</a>
              <span>
                {formatDate(match.date)}
                {match.competition && `, ${match.competition}`}
              </span>
              {match.events.length + match.attacks.length > 0 && (
                <span>{describeContents(match)}</span>
              )}
              <BackupControls match={match} />
              {idToConfirm === match.id ? (
                <span className="confirm" role="group" aria-label="Potwierdzenie usunięcia">
                  Usunąć na stałe?
                  <button
                    type="button"
                    className="danger"
                    onClick={() => void handleDelete(match.id)}
                  >
                    Tak, usuń
                  </button>
                  <button type="button" autoFocus onClick={() => setIdToConfirm(null)}>
                    Anuluj
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className="danger"
                  aria-label={`Usuń: ${formatMatchTitle(match)}, ${formatDate(match.date)}`}
                  onClick={() => setIdToConfirm(match.id)}
                >
                  Usuń
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
      <TeamList matches={matches ?? []} />
    </>
  )
}
