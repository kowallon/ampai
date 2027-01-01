import { useState, type SubmitEvent } from 'react'
import { releaseFocus } from '../player/releaseFocus'
import type { PlayerCommands } from '../player/useYouTubePlayer'
import { VideoPlayer } from '../player/VideoPlayer'
import { formatYouTubeLink, type VideoLink } from '../player/youtubeLink'
import {
  editAttack,
  getDraftSeconds,
  pickAttackPlace,
  startAttackOfShot,
  type AttackDraft,
} from './attackDraft'
import { AttackLegend, AttackPath } from './AttackDrawing'
import { AttackForm } from './AttackForm'
import { AttackList } from './AttackList'
import { findShotOfAttack, releaseShot, removeAttack } from './attacks'
import { getDraftCarry, getScreenCarry } from './assistHints'
import { getAssistKind, getAssistPosition, pickPlace } from './assists'
import { BackupControls } from './BackupControls'
import { BreaksForm } from './BreaksForm'
import { Field } from './Field'
import { HalvesForm } from './HalvesForm'
import { EventForm } from './EventForm'
import { EventList } from './EventList'
import { convertAttack, getScreenAim, getScreenAssist, getScreenPosition } from './eventPlaces'
import type { Match } from './match'
import {
  editEvent,
  findMissingParts,
  removeEvent,
  toggleHighlighted,
  type EventDraft,
} from './matchEvents'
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
          <BackupControls match={match} />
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
          {(match.video || match.events.length > 0 || match.attacks.length > 0) && (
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

/** The video, the pitch, the event or attack being described, and the saved ones. */
function Workspace({ match, video, attempt, player, onPlayer, onChange }: WorkspaceProps) {
  const [second, setSecond] = useState(0)
  const [draft, setDraft] = useState<EventDraft | null>(null)
  /** Never open together with an event, because both use the pitch. */
  const [attackDraft, setAttackDraft] = useState<AttackDraft | null>(null)
  const [wasPlaying, setWasPlaying] = useState(false)
  /** About the open event or attack. Kept here, because the pitch is marked in red too. */
  const [triedToSave, setTriedToSave] = useState(false)
  /** The event or attack from the lists whose place is shown on the pitch. */
  const [shownId, setShownId] = useState<string | null>(null)
  const shown = match.events.find(({ id }) => id === shownId)
  const shownAttack = match.attacks.find(({ id }) => id === shownId)
  const isBusy = draft !== null || attackDraft !== null
  const missing = draft && triedToSave ? findMissingParts(match, draft) : []

  const pause = () => {
    setWasPlaying(player?.isPlaying() ?? false)
    player?.pause()
  }

  const openDraft = (opened: EventDraft) => {
    pause()
    setShownId(opened.original?.id ?? null)
    setDraft(opened)
  }

  const closeDraft = () => {
    setDraft(null)
    setTriedToSave(false)
    if (wasPlaying) player?.play()
  }

  const openAttack = (opened: AttackDraft) => {
    pause()
    setShownId(opened.original?.id ?? null)
    setAttackDraft(opened)
  }

  const closeAttack = () => {
    setAttackDraft(null)
    setTriedToSave(false)
    if (wasPlaying) player?.play()
  }

  const show = (id: string, seconds: number) => {
    setShownId(id)
    player?.seekTo(seconds)
  }

  /** The place of the event marked on the pitch: of what is being described, or else of what is shown. */
  const getMarked = () => {
    if (draft) return draft.position
    return shown && !attackDraft ? getScreenPosition(match, shown) : null
  }
  /** The key action on the pitch, chosen in the same way and also as seen on the screen. */
  const drawnAttack =
    attackDraft ?? (!draft && shownAttack ? convertAttack(match, shownAttack) : null)
  const attackEnd = attackDraft
    ? attackDraft.endKind === 'shot' && attackDraft.shotId
      ? { kind: attackDraft.endKind, shotId: attackDraft.shotId }
      : null
    : (shownAttack?.end ?? null)
  const attackShot = drawnAttack && findShotOfAttack(match.events, { end: attackEnd })
  const describedSeconds = attackDraft
    ? getDraftSeconds(match, attackDraft)
    : (draft ?? shown)?.seconds ?? shownAttack?.startSeconds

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
            hint="Na pełnym ekranie nie działają klawisze S, F, T, A, P i Z."
          />
        )}
        <div>
          <Pitch
            match={match}
            // The pitch stays in the half of the event, even if the coach moves the video.
            half={getShownHalf(match.halves, describedSeconds ?? second)}
            position={getMarked()}
            assist={
              draft ? getAssistPosition(match, draft) : shown ? getScreenAssist(match, shown) : null
            }
            carry={draft ? getDraftCarry(match, draft) : shown && getScreenCarry(match, shown)}
            aim={
              draft
                ? getScreenAim(match, { ...draft, aim: getAim(draft) })
                : shown?.type === 'shot'
                  ? getScreenAim(match, shown)
                  : null
            }
            requiredPlaces={
              draft && (getAssistKind(match, draft) === 'pass' ? 'miejsce akcji i podania' : 'miejsce akcji')
            }
            missing={missing.includes('position') || missing.includes('assist-position')}
            onPick={
              draft
                ? (position) => setDraft(pickPlace(draft, position))
                : attackDraft && ((position) => setAttackDraft(pickAttackPlace(attackDraft, position)))
            }
          >
            {drawnAttack && (
              <AttackPath
                size={match.pitch}
                startPosition={drawnAttack.startPosition}
                steps={drawnAttack.steps}
                shot={
                  attackShot && {
                    position: getScreenPosition(match, attackShot),
                    aim: getScreenAim(match, attackShot),
                    result: attackShot.result,
                    playerNumber: attackShot.playerNumber,
                  }
                }
                chosenPart={attackDraft?.correctedIndex}
                runFrom={attackDraft?.runFrom}
              />
            )}
          </Pitch>
          {drawnAttack && (
            <AttackLegend
              steps={drawnAttack.steps}
              shotResults={attackShot ? [attackShot.result] : []}
            />
          )}
          <EventForm
            match={match}
            player={player}
            draft={draft}
            disabled={attackDraft !== null}
            triedToSave={triedToSave}
            onFailedSave={() => setTriedToSave(true)}
            onOpen={openDraft}
            onDraft={setDraft}
            onClose={closeDraft}
            onChange={onChange}
          />
          <AttackForm
            match={match}
            player={player}
            draft={attackDraft}
            disabled={draft !== null}
            triedToSave={triedToSave}
            onFailedSave={() => setTriedToSave(true)}
            onOpen={openAttack}
            onDraft={setAttackDraft}
            onClose={closeAttack}
            onChange={onChange}
          />
        </div>
      </div>
      <EventList
        match={match}
        shownId={shownId}
        // Opening another event would lose what the coach is just writing.
        disabled={isBusy}
        onShow={({ id, seconds }) => show(id, seconds)}
        onEdit={(event) => openDraft(editEvent(match, event))}
        onHighlight={(id) =>
          onChange((current) => ({ ...current, events: toggleHighlighted(current.events, id) }))
        }
        onDelete={(event) =>
          onChange((current) => ({
            ...current,
            events: removeEvent(current.events, event.id),
            attacks: releaseShot(current.attacks, event),
          }))
        }
        onAddAttack={(shot) => {
          openAttack(startAttackOfShot(shot))
          player?.seekTo(shot.seconds)
        }}
      />
      <AttackList
        match={match}
        shownId={shownId}
        disabled={isBusy}
        onShow={({ id, startSeconds }) => show(id, startSeconds)}
        onEdit={(attack) => openAttack(editAttack(match, attack))}
        onDelete={(id) =>
          onChange((current) => ({ ...current, attacks: removeAttack(current.attacks, id) }))
        }
      />
    </>
  )
}
