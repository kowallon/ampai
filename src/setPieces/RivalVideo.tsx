import { useEffect, useState } from 'react'
import type { PlayerCommands } from '../player/useYouTubePlayer'
import { VideoPlayer } from '../player/VideoPlayer'
import type { VideoLink } from '../player/youtubeLink'
import type { RivalMatch } from './rival'
import { describeRivalMatch } from './rivalLabels'

/** The chosen set piece. Every click makes a new object, so the same one can be shown again. */
export type RivalMoment = { setPieceId: string; seconds: number | null; play: boolean }

type RivalVideoProps = {
  match: RivalMatch
  moment: RivalMoment | null
  /** Must be stable. */
  onPlayer: (player: PlayerCommands | null) => void
}

export function RivalVideo({ match, moment, onPlayer }: RivalVideoProps) {
  // The number changes on every click, so the same link can be loaded again after an error.
  const [attempt, setAttempt] = useState(0)
  const { video } = match

  return (
    <div className="team-video">
      <p className="team-moment">
        <strong>{describeRivalMatch(match)}</strong>
      </p>
      {video ? (
        <>
          <MomentPlayer
            // A new player for every video, because the old one would still say that it is ready.
            key={`${video.videoId}-${video.startSeconds}-${attempt}`}
            video={video}
            moment={moment}
            onPlayer={onPlayer}
          />
          <button type="button" onClick={() => setAttempt((current) => current + 1)}>
            Otwórz nagranie ponownie
          </button>
        </>
      ) : (
        <p className="warning" role="note">
          Ten mecz nie ma linku do nagrania. Możesz go dodać obok albo wpisywać czas ręcznie.
        </p>
      )}
      {moment && moment.seconds === null && (
        <p className="hint" role="status">
          Ten fragment nie ma zapisanego czasu, więc film się nie przewinął.
        </p>
      )}
    </div>
  )
}

type MomentPlayerProps = {
  video: VideoLink
  moment: RivalMoment | null
  onPlayer: (player: PlayerCommands | null) => void
}

function MomentPlayer({ video, moment, onPlayer }: MomentPlayerProps) {
  const [player, setPlayer] = useState<PlayerCommands | null>(null)
  // Only the first moment: a changed start would load the whole video again.
  const [startSeconds] = useState(moment?.seconds ?? video.startSeconds)

  useEffect(() => {
    onPlayer(player)
    return () => onPlayer(null)
  }, [player, onPlayer])

  // It runs after a click and when the video gets ready, always with the last chosen moment.
  useEffect(() => {
    if (!player || !moment || moment.seconds === null) return
    player.seekTo(moment.seconds)
    if (moment.play) player.play()
    else player.pause()
  }, [player, moment])

  return (
    <VideoPlayer
      link={{ videoId: video.videoId, startSeconds }}
      describeTime={formatNothing}
      onSecond={ignoreSecond}
      onCommands={setPlayer}
      hint="F: dodaj stały fragment. Na pełnym ekranie ten klawisz nie działa."
    />
  )
}

/** Matches of the rival have no halves, so there is no match minute to show. */
function formatNothing() {
  return ''
}

/** Must be the same function every time. */
function ignoreSecond() {}
