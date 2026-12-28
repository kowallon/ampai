import { expect, test } from 'vitest'
import { formatYouTubeLink, parseYouTubeLink } from './youtubeLink'

const videoId = 'abc_DEF-123'

test.each([
  [`https://www.youtube.com/watch?v=${videoId}`, 0],
  [`https://www.youtube.com/watch?v=${videoId}&t=1001s`, 1001],
  [`https://www.youtube.com/watch?app=desktop&t=1001&v=${videoId}`, 1001],
  [`https://m.youtube.com/watch?v=${videoId}`, 0],
  [`https://youtu.be/${videoId}?si=xyz&t=75`, 75],
  [`https://www.youtube.com/live/${videoId}?t=1h2m3s`, 3723],
  [`https://www.youtube.com/embed/${videoId}?start=30`, 30],
  [`  youtube.com/watch?v=${videoId}  `, 0],
  [`https://youtu.be/${videoId}?t=abc`, 0],
])('odczytuje film i czas startu z %s', (link, startSeconds) => {
  expect(parseYouTubeLink(link)).toEqual({ videoId, startSeconds })
})

test.each([
  '',
  'mecz',
  'https://www.youtube.com/',
  'https://www.youtube.com/watch',
  'https://www.youtube.com/watch?v=krotkie',
  'https://www.youtube.com/playlist?list=PL123',
  'https://youtu.be/',
  `https://example.com/watch?v=${videoId}`,
  `https://youtube.com.example.com/watch?v=${videoId}`,
  `javascript:alert("${videoId}")`,
])('odrzuca "%s"', (link) => {
  expect(parseYouTubeLink(link)).toBeNull()
})

test.each([
  { videoId: 'abc_DEF-123', startSeconds: 0 },
  { videoId: 'abc_DEF-123', startSeconds: 1001 },
])('zapisany link daje się odczytać ponownie: %o', (link) => {
  expect(parseYouTubeLink(formatYouTubeLink(link))).toEqual(link)
})
