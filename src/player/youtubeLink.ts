export type VideoLink = {
  videoId: string
  startSeconds: number
}

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'www.youtube-nocookie.com',
])

/** Returns null when the text is not a link to a single YouTube video. */
export function parseYouTubeLink(text: string): VideoLink | null {
  const url = toUrl(text.trim())
  if (!url) return null

  const videoId = findVideoId(url)
  if (!videoId || !/^[\w-]{11}$/.test(videoId)) return null

  const start = url.searchParams.get('t') ?? url.searchParams.get('start') ?? ''
  return { videoId, startSeconds: parseStart(start) }
}

/** The opposite of parseYouTubeLink, used to show a saved link again. */
export function formatYouTubeLink({ videoId, startSeconds }: VideoLink): string {
  const link = `https://www.youtube.com/watch?v=${videoId}`
  return startSeconds > 0 ? `${link}&t=${startSeconds}s` : link
}

function toUrl(text: string): URL | null {
  try {
    return new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    return null
  }
}

function findVideoId(url: URL): string | null | undefined {
  const [first, second] = url.pathname.split('/').filter(Boolean)

  if (url.hostname === 'youtu.be') return first
  if (!YOUTUBE_HOSTS.has(url.hostname)) return null
  if (first === 'watch') return url.searchParams.get('v')
  if (first === 'live' || first === 'embed') return second
  return null
}

/** "1001", "1001s" and "1h2m3s" are valid; an unreadable value means the beginning. */
function parseStart(text: string): number {
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(text)
  if (!match) return 0
  return Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0)
}
