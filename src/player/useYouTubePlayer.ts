import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { loadYouTubeApi } from './youtubeApi'
import type { VideoLink } from './youtubeLink'

export type PlayerErrorKind = 'not-found' | 'embedding-blocked' | 'no-connection' | 'playback'

export type PlayerStatus = 'loading' | 'ready' | PlayerErrorKind

/** The only way the rest of the app talks to the video. */
export type PlayerCommands = {
  /** The current second of the recording, or null when there is no player. */
  getTime: () => number | null
  isPlaying: () => boolean
  play: () => void
  pause: () => void
  togglePlay: () => void
  seekBy: (seconds: number) => void
  seekTo: (seconds: number) => void
  setRate: (rate: number) => void
}

const READY_TIMEOUT_MS = 15_000
const TIME_REFRESH_MS = 250
/** After a seek the player reports the old time until the new part loads; 3 s was measured. */
const SEEK_TIMEOUT_MS = 10_000

/** A seek that the player has not carried out yet. */
type PendingSeek = { from: number; target: number; at: number }

export function useYouTubePlayer(
  containerRef: RefObject<HTMLDivElement | null>,
  { videoId, startSeconds }: VideoLink,
) {
  const playerRef = useRef<YT.Player | null>(null)
  const pendingSeekRef = useRef<PendingSeek | null>(null)
  const [status, setStatus] = useState<PlayerStatus>('loading')
  const [isPlaying, setIsPlaying] = useState(false)
  const [rate, setRate] = useState(1)
  const [time, setTime] = useState(startSeconds)
  const [duration, setDuration] = useState(0)

  /** The shown time and the saved times both come from here, so they always agree. */
  const getTime = useCallback(() => {
    const player = playerRef.current
    if (!player) return null
    const reported = player.getCurrentTime() || 0
    const pending = pendingSeekRef.current
    if (pending && !isSeekFinished(pending, reported)) return pending.target
    pendingSeekRef.current = null
    return reported
  }, [])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let cancelled = false
    let player: YT.Player | null = null
    let readyTimer: ReturnType<typeof setTimeout> | undefined
    let refreshTimer: ReturnType<typeof setInterval> | undefined

    const start = (api: typeof YT) => {
      if (cancelled) return

      // The API replaces this element with an iframe, so React must not own it.
      const target = document.createElement('div')
      container.replaceChildren(target)
      readyTimer = setTimeout(() => setStatus('no-connection'), READY_TIMEOUT_MS)

      player = new api.Player(target, {
        width: '100%',
        height: '100%',
        videoId,
        playerVars: { start: startSeconds, playsinline: 1, hl: 'pl', origin: location.origin },
        events: {
          onReady: ({ target: readyPlayer }) => {
            if (cancelled) return
            clearTimeout(readyTimer)
            playerRef.current = readyPlayer
            // An error may arrive first and must stay visible.
            setStatus((current) =>
              current === 'loading' || current === 'no-connection' ? 'ready' : current,
            )
            refreshTimer = setInterval(() => {
              setTime(getTime() ?? 0)
              setDuration(readyPlayer.getDuration() || 0)
            }, TIME_REFRESH_MS)
          },
          onStateChange: ({ data }) => {
            if (cancelled) return
            setIsPlaying(data === api.PlayerState.PLAYING || data === api.PlayerState.BUFFERING)
            if (data === api.PlayerState.PLAYING) setStatus('ready')
          },
          onPlaybackRateChange: ({ data }) => {
            if (!cancelled) setRate(data)
          },
          onError: ({ data }) => {
            if (cancelled) return
            clearTimeout(readyTimer)
            setStatus(toErrorKind(data))
          },
        },
      })
    }

    loadYouTubeApi().then(start, () => {
      if (!cancelled) setStatus('no-connection')
    })

    return () => {
      cancelled = true
      clearTimeout(readyTimer)
      clearInterval(refreshTimer)
      playerRef.current = null
      pendingSeekRef.current = null
      player?.destroy()
      container.replaceChildren()
    }
  }, [containerRef, videoId, startSeconds, getTime])

  const commands = useMemo<PlayerCommands>(() => {
    const seekTo = (seconds: number) => {
      const player = playerRef.current
      if (!player) return
      const end = player.getDuration() || Number.POSITIVE_INFINITY
      const target = Math.min(Math.max(0, seconds), end)
      const from = player.getCurrentTime() || 0
      pendingSeekRef.current = { from, target, at: performance.now() }
      player.seekTo(target, true)
    }

    const isPlaying = () => {
      const state = playerRef.current?.getPlayerState()
      // 1 = playing, 3 = buffering
      return state === 1 || state === 3
    }
    const play = () => playerRef.current?.playVideo()
    const pause = () => playerRef.current?.pauseVideo()

    return {
      getTime,
      isPlaying,
      play,
      pause,
      seekTo,
      seekBy: (seconds) => {
        // Quick repeated presses add up, because getTime already includes the previous seek.
        const time = getTime()
        if (time !== null) seekTo(time + seconds)
      },
      togglePlay: () => (isPlaying() ? pause() : play()),
      setRate: (nextRate) => playerRef.current?.setPlaybackRate(nextRate),
    }
  }, [getTime])

  return { status, isPlaying, rate, time, duration, commands }
}

/** The reported time jumps from the old place to the new one, so the closer place decides. */
function isSeekFinished({ from, target, at }: PendingSeek, reported: number): boolean {
  const distance = Math.abs(reported - target)
  if (distance < 1 || distance < Math.abs(reported - from)) return true
  return performance.now() - at > SEEK_TIMEOUT_MS
}

function toErrorKind(code: number): PlayerErrorKind {
  if (code === 100) return 'not-found'
  if (code === 101 || code === 150) return 'embedding-blocked'
  return 'playback'
}
