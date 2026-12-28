import { useState, type SubmitEvent } from 'react'
import { releaseFocus } from '../player/releaseFocus'
import type { PlayerCommands } from '../player/useYouTubePlayer'
import { VideoPlayer } from '../player/VideoPlayer'
import { formatYouTubeLink } from '../player/youtubeLink'
import { BreaksForm } from './BreaksForm'
import { Field } from './Field'
import { HalvesForm } from './HalvesForm'
import { parseVideo } from './matchFields'
import { MatchForm } from './MatchForm'
import { describeMatchTime, formatMatchTitle } from './matchLabels'
import { useSavedMatch, type SaveStatus, type UnsavedMatchRef } from './useSavedMatch'

type MatchScreenProps = {
  id: string
  unsavedRef: UnsavedMatchRef
}

export function MatchScreen({ id, unsavedRef }: MatchScreenProps) {
  const { match, loadProblem, saveStatus, change } = useSavedMatch(id, unsavedRef)
  // The number changes on every submit, so the same link can be loaded again after an error.
  const [attempt, setAttempt] = useState(0)
  // Kept here, because the video and the forms below it need it.
  const [player, setPlayer] = useState<PlayerCommands | null>(null)

  const reopenVideo = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAttempt((current) => current + 1)
    releaseFocus()
  }

  return (
    <>
      <a href="#">← Lista meczów</a>

      {loadProblem && (
        <p className="error" role="alert">
          {loadProblem === 'missing'
            ? 'Tego meczu nie ma w tej przeglądarce. Mógł zostać usunięty.'
            : 'Nie udało się odczytać meczu. Odśwież stronę i spróbuj ponownie.'}
        </p>
      )}
      {!match && !loadProblem && <p role="status">Otwieranie meczu…</p>}

      {match && (
        <>
          <h2>{formatMatchTitle(match)}</h2>
          <form className="link-row" onSubmit={reopenVideo}>
            <Field
              label="Link do nagrania na YouTube"
              placeholder="https://www.youtube.com/watch?v=…"
              initialText={match.video ? formatYouTubeLink(match.video) : ''}
              parse={parseVideo}
              onValue={(video) => change((current) => ({ ...current, video }))}
            />
            <button disabled={!match.video}>Otwórz ponownie</button>
          </form>
          {match.video && (
            <VideoPlayer
              key={`${match.video.videoId}-${match.video.startSeconds}-${attempt}`}
              link={match.video}
              describeTime={(seconds) => describeMatchTime(match, seconds)}
              onCommands={setPlayer}
            />
          )}

          {/* Next to the form, so the coach sees it while typing; it must not cover the video. */}
          <SaveMessage status={saveStatus} onRetry={() => change((current) => current)} />
          {/* Close to the video, because breaks are marked while watching. */}
          <BreaksForm match={match} player={player} onChange={change} />
          <HalvesForm match={match} player={player} onChange={change} />
          <MatchForm match={match} onChange={change} />
        </>
      )}
    </>
  )
}

function SaveMessage({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  if (status === 'failed') {
    return (
      <p className="error" role="alert">
        Nie udało się zapisać zmian. Są tylko na tym ekranie i znikną po zamknięciu strony.{' '}
        <button type="button" onClick={onRetry}>
          Zapisz ponownie
        </button>
      </p>
    )
  }
  return (
    <p className="save-status" role="status">
      {status === 'saving' && 'Zapisywanie…'}
      {status === 'saved' && 'Zapisano'}
    </p>
  )
}
