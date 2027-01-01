import { useState, type SubmitEvent } from 'react'
import { TextField } from '../match/Field'
import { rivalAddress } from '../match/matchAddress'
import { RemoveButton } from '../match/RemoveButton'
import { useSavedTeamNames } from '../match/useSavedTeamNames'
import { createRival, findRivalByName } from './rival'
import { describeRival } from './rivalLabels'
import { forgetRivalBackup } from './rivalBackupStore'
import { RivalBackup } from './RivalBackup'
import { deleteRival } from './rivalStore'
import { useRivals, type UnsavedRivalRef } from './useRivals'

/** Analysed rivals on the main page. */
export function RivalList({ unsavedRef }: { unsavedRef: UnsavedRivalRef }) {
  const { rivals, hasFailed, setRivals } = useRivals(unsavedRef)
  const teamNames = useSavedTeamNames()
  const [name, setName] = useState('')
  const [triedToAdd, setTriedToAdd] = useState(false)
  const isNameMissing = triedToAdd && name.trim() === ''
  const [deleteProblem, setDeleteProblem] = useState(false)

  const open = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (!rivals) return
    if (!trimmed) {
      setTriedToAdd(true)
      return
    }
    const existing = findRivalByName(rivals, trimmed)
    const rival = existing ?? createRival(crypto.randomUUID(), trimmed)
    // The rival screen saves it, and opens it even when saving is impossible.
    if (!existing) unsavedRef.current = rival
    location.hash = rivalAddress(rival.id)
  }

  const handleDelete = async (id: string) => {
    try {
      await deleteRival(id)
      // Leaving it would do no harm, so the coach does not have to know.
      forgetRivalBackup(id).catch(() => {})
      // Otherwise a version that could not be saved would come back.
      if (unsavedRef.current?.id === id) unsavedRef.current = null
      setRivals((current) => current && current.filter((rival) => rival.id !== id))
      setDeleteProblem(false)
    } catch {
      setDeleteProblem(true)
    }
  }

  return (
    <section className="card" aria-labelledby="rivals-heading">
      <h2 id="rivals-heading">Stałe fragmenty</h2>
      <p className="hint">
        Rożne, wolne i auty rywala z kilku meczów, żeby znaleźć jego schematy. Analizę z pliku otwiera
        ten sam przycisk „Wczytaj plik” co mecz.
      </p>
      <form className="link-row" onSubmit={open}>
        <TextField
          label="Drużyna do analizy"
          required
          missing={isNameMissing}
          text={name}
          error={null}
          suggestions={teamNames}
          onText={setName}
        />
        <button disabled={!rivals}>Dodaj drużynę</button>
      </form>
      {isNameMissing && (
        <p className="error" role="alert">
          Wpisz nazwę drużyny.
        </p>
      )}

      {hasFailed && (
        <p className="error" role="alert">
          Nie udało się odczytać analiz rywali.
        </p>
      )}
      {deleteProblem && (
        <p className="error" role="alert">
          Nie udało się usunąć analizy. Spróbuj ponownie.
        </p>
      )}
      <ul className="match-list">
        {rivals?.map((rival) => (
          <li key={rival.id}>
            <a href={rivalAddress(rival.id)}>{rival.name}</a>
            <span>{describeRival(rival)}</span>
            <RivalBackup rival={rival} />
            <RemoveButton
              label="Usuń"
              description={`Usuń analizę: ${rival.name}`}
              question="Usunąć całą analizę na stałe?"
              confirmLabel="Tak, usuń"
              disabled={false}
              onRemove={() => void handleDelete(rival.id)}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}
