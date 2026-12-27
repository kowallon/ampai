const API_URL = 'https://www.youtube.com/iframe_api'
const LOAD_TIMEOUT_MS = 10_000

let pending: Promise<typeof YT> | null = null

/** Loads the official IFrame API once. After a failure the next call tries again. */
export function loadYouTubeApi(): Promise<typeof YT> {
  if (isApiReady()) return Promise.resolve(window.YT)
  pending ??= requestApi().finally(() => {
    pending = null
  })
  return pending
}

function isApiReady(): boolean {
  return typeof window.YT?.Player === 'function'
}

function requestApi(): Promise<typeof YT> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')

    const fail = () => {
      clearTimeout(timer)
      script.remove()
      // A half-loaded API marks itself as "loading" and would ignore the next attempt.
      if (!isApiReady()) Reflect.deleteProperty(window, 'YT')
      reject(new Error('YouTube API is unavailable'))
    }
    const timer = setTimeout(fail, LOAD_TIMEOUT_MS)

    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer)
      resolve(window.YT)
    }
    script.src = API_URL
    script.onerror = fail
    document.head.append(script)
  })
}
