import { act } from '@testing-library/react'

/** Stand-in for the YouTube player: keeps time and state, plays nothing. */
export class FakePlayer {
  static last: FakePlayer

  currentTime: number
  state = 5
  rate = 1
  destroyed = false
  /** Like the real player, a new time is visible only after a delay when this is set. */
  delaySeek = false
  seeks: number[] = []

  constructor(
    readonly element: HTMLElement,
    readonly options: YT.PlayerOptions,
  ) {
    this.currentTime = options.playerVars?.start ?? 0
    FakePlayer.last = this
  }

  getCurrentTime = () => this.currentTime
  getDuration = () => 6000
  getPlayerState = () => this.state
  playVideo = () => this.changeState(1)
  pauseVideo = () => this.changeState(2)
  seekTo = (seconds: number) => {
    this.seeks.push(seconds)
    if (!this.delaySeek) this.currentTime = seconds
  }
  setPlaybackRate = (rate: number) => {
    this.rate = rate
    this.options.events?.onPlaybackRateChange?.({ data: rate, target: this.asPlayer() })
  }
  destroy = () => {
    this.destroyed = true
  }

  ready() {
    act(() => this.options.events?.onReady?.({ target: this.asPlayer() }))
  }
  fail(code: number) {
    act(() => this.options.events?.onError?.({ data: code, target: this.asPlayer() }))
  }
  changeState(state: number) {
    this.state = state
    this.options.events?.onStateChange?.({ data: state, target: this.asPlayer() })
  }

  private asPlayer() {
    return this as unknown as YT.Player
  }
}

export function installFakeYouTube() {
  window.YT = {
    Player: FakePlayer,
    PlayerState: { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 },
  } as unknown as typeof YT
}

export function removeFakeYouTube() {
  Reflect.deleteProperty(window, 'YT')
}
