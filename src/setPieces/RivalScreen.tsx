import { useEffect, useRef, useState } from 'react'
import { Field } from '../match/Field'
import type { Parsed } from '../match/matchFields'
import { getToday } from '../match/matchLabels'
import { SaveMessage } from '../match/MatchStatus'
import { uniqueTeamNames } from '../match/teamNames'
import { useSavedTeamNames } from '../match/useSavedTeamNames'
import type { PlayerCommands } from '../player/useYouTubePlayer'
import { useSavedRecord, type LoadProblem, type RecordStore } from '../useSavedRecord'
import {
  changeRivalMatch,
  createRivalMatch,
  findRivalByName,
  getKnownNumbers,
  removeRivalMatch,
  sortRivalMatches,
  type Rival,
  type RivalSetPiece,
} from './rival'
import { RivalBackup } from './RivalBackup'
import { RivalMatches } from './RivalMatches'
import { RivalMatchForm } from './RivalMatchForm'
import { loadRival, saveRival } from './rivalStore'
import { RivalVideo, type RivalMoment } from './RivalVideo'
import { editSetPiece, type SetPieceDraft } from './setPieceDraft'
import { SetPieceForm } from './SetPieceForm'
import { SetPiecePatterns } from './SetPiecePatterns'
import { useRivals, type UnsavedRivalRef } from './useRivals'

const RIVAL_STORE: RecordStore<Rival> = { load: loadRival, save: saveRival }

type RivalScreenProps = {
  id: string
  unsavedRef: UnsavedRivalRef
}

export function RivalScreen({ id, unsavedRef }: RivalScreenProps) {
  const { value: rival, loadProblem, saveStatus, change } = useSavedRecord(
    id,
    unsavedRef,
    RIVAL_STORE,
  )

  return (
    <>
      <a href="#">← Strona główna</a>
      {!rival && <RivalLoadMessage problem={loadProblem} />}
      {rival && (
        <>
          <h2>{rival.name}: stałe fragmenty</h2>
          <SaveMessage status={saveStatus} onRetry={() => change((current) => current)} />
          <RivalBackup rival={rival} />
          <RivalWorkspace rival={rival} unsavedRef={unsavedRef} onChange={change} />
        </>
      )}
    </>
  )
}

function RivalLoadMessage({ problem }: { problem: LoadProblem | null }) {
  if (!problem) return <p role="status">Otwieranie analizy…</p>
  return (
    <p className="error" role="alert">
      {problem === 'missing'
        ? 'Tej analizy nie ma w tej przeglądarce. Mogła zostać usunięta.'
        : 'Nie udało się odczytać analizy. Odśwież stronę i spróbuj ponownie.'}
    </p>
  )
}

type RivalWorkspaceProps = {
  rival: Rival
  unsavedRef: UnsavedRivalRef
  onChange: (update: (rival: Rival) => Rival) => void
}

/** The matches of the rival, the video of the chosen one, and the set pieces from all of them. */
function RivalWorkspace({ rival, unsavedRef, onChange }: RivalWorkspaceProps) {
  // Remembered from the start: a corrected date changes the order, but not the open match.
  const [matchId, setMatchId] = useState(() => sortRivalMatches(rival.matches)[0]?.id ?? null)
  const [moment, setMoment] = useState<RivalMoment | null>(null)
  const workspaceRef = useRef<HTMLDivElement>(null)
  const [draft, setDraft] = useState<SetPieceDraft | null>(null)
  const [player, setPlayer] = useState<PlayerCommands | null>(null)
  const { rivals } = useRivals(unsavedRef)
  const savedNames = useSavedTeamNames()
  const otherRivals = (rivals ?? []).filter(({ id }) => id !== rival.id)
  const match = rival.matches.find(({ id }) => id === matchId)
  const shown = rival.setPieces.find(({ id }) => id === moment?.setPieceId) ?? null

  // The small maps are far below the video. It waits for the right match to be drawn.
  useEffect(() => {
    if (moment?.play) workspaceRef.current?.scrollIntoView({ block: 'start' })
  }, [moment])

  const openMatch = (id: string | null) => {
    setMatchId(id)
    setMoment(null)
  }

  const addMatch = () => {
    const added = createRivalMatch(crypto.randomUUID(), getToday())
    onChange((current) => ({ ...current, matches: [...current.matches, added] }))
    openMatch(added.id)
  }

  const removeMatch = (id: string) => {
    onChange((current) => removeRivalMatch(current, id))
    if (id === matchId) {
      const others = rival.matches.filter((other) => other.id !== id)
      openMatch(sortRivalMatches(others)[0]?.id ?? null)
    }
  }

  const show = ({ id, matchId: shownMatchId, seconds }: RivalSetPiece, play: boolean) => {
    setMatchId(shownMatchId)
    // A new object every time, so the same moment can be shown again.
    setMoment({ setPieceId: id, seconds, play })
  }

  const parseName = (text: string): Parsed<string> => {
    const name = text.trim()
    if (!name) return { error: 'Wpisz nazwę drużyny.' }
    return findRivalByName(otherRivals, name)
      ? { error: 'Analiza tej drużyny już jest na stronie głównej.' }
      : { value: name }
  }

  return (
    <>
      <RivalMatches
        rival={rival}
        openId={matchId}
        disabled={draft !== null}
        onOpen={openMatch}
        onAdd={addMatch}
        onRemove={removeMatch}
      />

      {match && (
        <div className="workspace rival-workspace" key={match.id} ref={workspaceRef}>
          <RivalVideo match={match} moment={moment} onPlayer={setPlayer} />
          <div>
            <SetPieceForm
              match={match}
              shown={shown}
              knownNumbers={getKnownNumbers(rival)}
              player={player}
              draft={draft}
              onDraft={setDraft}
              onChange={onChange}
            />
            <RivalMatchForm
              match={match}
              suggestions={uniqueTeamNames([
                ...savedNames,
                ...otherRivals.map(({ name }) => name),
              ])}
              onChange={(changes) => {
                // The moment belongs to the old video.
                if ('video' in changes) setMoment(null)
                onChange((current) => changeRivalMatch(current, match.id, changes))
              }}
            />
          </div>
        </div>
      )}

      <SetPiecePatterns
        rival={rival}
        shownId={moment?.setPieceId ?? null}
        disabled={draft !== null}
        onShow={(setPiece) => show(setPiece, true)}
        onEdit={(setPiece) => {
          show(setPiece, false)
          setDraft(editSetPiece(setPiece))
        }}
        onRemove={(id) =>
          onChange((current) => ({
            ...current,
            setPieces: current.setPieces.filter((setPiece) => setPiece.id !== id),
          }))
        }
      />

      <section className="card" aria-labelledby="rival-notes-heading">
        <h3 id="rival-notes-heading">Wnioski trenera</h3>
        <textarea
          aria-labelledby="rival-notes-heading"
          className="coach-notes"
          rows={6}
          value={rival.notes}
          onChange={(event) => {
            const notes = event.target.value
            onChange((current) => ({ ...current, notes }))
          }}
        />
      </section>

      <form className="card" onSubmit={(event) => event.preventDefault()}>
        <Field
          label="Nazwa analizowanej drużyny"
          required
          initialText={rival.name}
          parse={parseName}
          onValue={(name) => onChange((current) => ({ ...current, name }))}
        />
      </form>
    </>
  )
}
