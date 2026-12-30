import { useEffect, useState } from 'react'
import type { Match } from '../match/match'
import { describeMatchTime, formatDate, formatMatchTitle } from '../match/matchLabels'
import type { PlayerCommands } from '../player/useYouTubePlayer'
import { VideoPlayer } from '../player/VideoPlayer'

/** The moment chosen on a map. Every click makes a new object, so the same one can be shown again. */
export type Moment = { match: Match; seconds: number }

/** One player for all matches. It changes the video only when the moment is in another one. */
export function TeamVideo({ moment }: { moment: Moment | null }) {
  if (!moment) {
    return <p className="hint">Kliknij strzał lub akcję, a tutaj włączy się nagranie tego meczu.</p>
  }
  const { match, seconds } = moment
  return (
    <>
      <p className="team-moment" role="status">
        <strong>{formatMatchTitle(match)}</strong>
        <br />
        {formatDate(match.date)}, {describeMatchTime(match, seconds)}
      </p>
      {match.video ? (
        // A new player for every video, because the old one would still say that it is ready.
        <MomentPlayer key={match.video.videoId} videoId={match.video.videoId} moment={moment} />
      ) : (
        <p className="warning" role="note">
          Ten mecz nie ma linku do nagrania. Dodasz go na ekranie meczu.
        </p>
      )}
    </>
  )
}

function MomentPlayer({ videoId, moment }: { videoId: string; moment: Moment }) {
  const [player, setPlayer] = useState<PlayerCommands | null>(null)
  // Only the first moment: a changed start would load the whole video again.
  const [startSeconds] = useState(moment.seconds)

  // It runs after a click and when the video gets ready, always with the last chosen moment.
  useEffect(() => {
    player?.seekTo(moment.seconds)
    player?.play()
  }, [player, moment])

  return (
    <VideoPlayer
      link={{ videoId, startSeconds }}
      describeTime={(seconds) => describeMatchTime(moment.match, seconds)}
      onSecond={ignoreSecond}
      onCommands={setPlayer}
    />
  )
}

/** Must be the same function every time. */
function ignoreSecond() {}
