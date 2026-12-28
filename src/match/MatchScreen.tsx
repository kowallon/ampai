import { useState, type SubmitEvent } from 'react'
import { releaseFocus } from '../player/releaseFocus'
import type { PlayerCommands } from '../player/useYouTubePlayer'
import { VideoPlayer } from '../player/VideoPlayer'
import { formatYouTubeLink, type VideoLink } from '../player/youtubeLink'
import { getAssistPosition, pickPlace } from './assists'
import { BreaksForm } from './BreaksForm'
import { Field } from './Field'
import { HalvesForm } from './HalvesForm'
import { EventForm } from './EventForm'
import { EventList } from './EventList'
import { getScreenAim, getScreenAssist, getScreenPosition } from './eventPlaces'
import type { Match, MatchEvent } from './match'
import { editEvent, removeEvent, toggleHighlighted, type EventDraft } from './matchEvents'
import { reportAddress } from './matchAddress'
import { parseVideo } from './matchFields'
import { MatchForm } from './MatchForm'
import { describeMatchTime, formatMatchTitle } from './matchLabels'
import { getShownHalf } from './matchMinute'
import { LoadMessage, SaveMessage } from './MatchStatus'
import { Pitch } from './Pitch'
import { getAim } from './shotAim'
import { useSavedMatch, type UnsavedMatchRef } from './useSavedMatch'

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

      {!match && <LoadMessage problem={loadProblem} />}

      {match && (
        <>
          <div className="heading-row">
            <h2>{formatMatchTitle(match)}</h2>
            <a className="button" href={reportAddress(id)}>
              Raport z meczu →
            </a>
          </div>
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
          {/* Saved events stay available even when the link has been removed. */}
          {(match.video || match.events.length > 0) && (
            <Workspace
              // An unfinished event belongs to one recording, but survives opening it again.
              key={match.video?.videoId}
              match={match}
              video={match.video}
              attempt={attempt}
              player={player}
              onPlayer={setPlayer}
              onChange={change}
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

type WorkspaceProps = {
  match: Match
  video: VideoLink | null
  attempt: number
  player: PlayerCommands | null
  onPlayer: (player: PlayerCommands | null) => void
  onChange: (update: (match: Match) => Match) => void
}

/** The video, the pitch, the event being added or corrected, and the saved events. */
function Workspace({ match, video, attempt, player, onPlayer, onChange }: WorkspaceProps) {
  const [second, setSecond] = useState(0)
  const [draft, setDraft] = useState<EventDraft | null>(null)
  const [wasPlaying, setWasPlaying] = useState(false)
  /** The event from the list whose place is shown on the pitch. */
  const [shownId, setShownId] = useState<string | null>(null)
  const shown = match.events.find(({ id }) => id === shownId)

  const openDraft = (opened: EventDraft) => {
    setWasPlaying(player?.isPlaying() ?? false)
    player?.pause()
    setShownId(opened.original?.id ?? null)
    setDraft(opened)
  }

  const closeDraft = () => {
    setDraft(null)
    if (wasPlaying) player?.play()
  }

  const show = (event: MatchEvent) => {
    setShownId(event.id)
    player?.seekTo(event.seconds)
  }

  return (
    <>
      <div className="workspace">
        {video && (
          <VideoPlayer
            key={`${video.startSeconds}-${attempt}`}
            link={video}
            describeTime={(seconds) => describeMatchTime(match, seconds)}
            onSecond={setSecond}
            onCommands={onPlayer}
            hint="Na pełnym ekranie nie działają klawisze S, F, T, P i Z."
          />
        )}
        <div>
          <Pitch
            match={match}
            // The pitch stays in the half of the event, even if the coach moves the video.
            half={getShownHalf(match.halves, (draft ?? shown)?.seconds ?? second)}
            position={draft ? draft.position : shown ? getScreenPosition(match, shown) : null}
            assist={
              draft ? getAssistPosition(match, draft) : shown ? getScreenAssist(match, shown) : null
            }
            aim={
              draft
                ? getScreenAim(match, { ...draft, aim: getAim(draft) })
                : shown?.type === 'shot'
                  ? getScreenAim(match, shown)
                  : null
            }
            onPick={draft && ((position) => setDraft(pickPlace(draft, position)))}
          />
          <EventForm
            match={match}
            player={player}
            draft={draft}
            onOpen={openDraft}
            onDraft={setDraft}
            onClose={closeDraft}
            onChange={onChange}
          />
        </div>
      </div>
      <EventList
        match={match}
        shownId={shownId}
        // Opening another event would lose what the coach is just writing.
        disabled={draft !== null}
        onShow={show}
        onEdit={(event) => openDraft(editEvent(match, event))}
        onHighlight={(id) =>
          onChange((current) => ({ ...current, events: toggleHighlighted(current.events, id) }))
        }
        onDelete={(id) =>
          onChange((current) => ({ ...current, events: removeEvent(current.events, id) }))
        }
      />
    </>
  )
}
