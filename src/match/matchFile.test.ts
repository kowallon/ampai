import { openDB } from 'idb'
import { expect, test } from 'vitest'
import { createMatch, MATCH_FORMAT_VERSION, type Match } from './match'
import { openAnalysisFile } from '../openAnalysisFile'
import { formatMatchFile, getMatchFileName, parseMatchFile } from './matchFile'
import { loadMatch } from './matchStore'

/** Files kept exactly as each version saved them. Never edit them; add a new one for a new version. */
const SAVED_FILES = import.meta.glob<string>('./savedFiles/version-*.json', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const VERSIONS = Array.from({ length: MATCH_FORMAT_VERSION }, (_, index) => index + 1)

function savedFile(version: number): string {
  const text = SAVED_FILES[`./savedFiles/version-${version}.json`]
  if (!text) throw new Error(`Brakuje przykładowego pliku w wersji ${version}`)
  return text
}

function savedMatch(version: number): Record<string, unknown> {
  return JSON.parse(savedFile(version)).match
}

function read(text: string): Match {
  const parsed = parseMatchFile(text)
  if ('error' in parsed) throw new Error(parsed.error)
  return parsed.value
}

/** The newest saved file with one value changed, e.g. "events.1.seconds"; undefined removes it. */
function changedFile(path: string, value: unknown): string {
  const match = savedMatch(MATCH_FORMAT_VERSION)
  const keys = path.split('.')
  const last = keys.pop()!
  const parent = keys.reduce<any>((current, key) => current[key], match)
  expect(parent).toHaveProperty(last)
  parent[last] = value
  return JSON.stringify({ application: 'AmpAi', match })
}

test('zapis i odczyt dają identyczne dane, także gdy mecz jest pusty', () => {
  const full = savedMatch(MATCH_FORMAT_VERSION) as Match
  const empty = createMatch('mecz-1', '2026-12-28')

  expect(read(formatMatchFile(full))).toEqual(full)
  expect(read(formatMatchFile(empty))).toEqual(empty)
})

test.each(VERSIONS)('plik w wersji %i otwiera się i niczego nie traci', (version) => {
  expect(savedMatch(version).formatVersion).toBe(version)
  expect(read(savedFile(version))).toMatchObject({
    ...savedMatch(version),
    formatVersion: MATCH_FORMAT_VERSION,
  })
})

test.each(VERSIONS)('mecz w wersji %i jest taki sam z pliku i z przeglądarki', async (version) => {
  const database = await openDB('ampai', 1, {
    upgrade: (created) => void created.createObjectStore('matches', { keyPath: 'id' }),
  })
  await database.put('matches', savedMatch(version))
  database.close()

  expect(await loadMatch('przyklad')).toEqual(read(savedFile(version)))
})

test('plik z nowszej wersji ma własny komunikat, nawet gdy jego danych nie da się odczytać', () => {
  const match = { formatVersion: MATCH_FORMAT_VERSION + 1, nowe: 'pole' }

  expect(parseMatchFile(JSON.stringify({ application: 'AmpAi', match }))).toEqual({
    error: expect.stringContaining('nowszej wersji'),
  })
})

test.each([
  ['pusty', ''],
  ['ucięty', savedFile(MATCH_FORMAT_VERSION).slice(0, -200)],
  ['z innego programu', '{"match":{"formatVersion":7}}'],
  ['bez meczu', '{"application":"AmpAi"}'],
  ['z samym null', 'null'],
  ['ze starą wersją bez danych', '{"application":"AmpAi","match":{"formatVersion":2}}'],
  ['z wersją zero', changedFile('formatVersion', 0)],
  ['z wersją jako tekst', changedFile('formatVersion', '7')],
])('plik %s daje komunikat', (_, text) => {
  expect(parseMatchFile(text)).toEqual({ error: expect.stringContaining('Nie udało się odczytać') })
})

test.each([
  ['id', 'a/raport'],
  ['date', '20.12.2026'],
  ['video.videoId', '"><script>'],
  ['teams.away', undefined],
  ['teams.home.players', {}],
  ['score.home', '1'],
  ['halfMinutes', 0],
  ['pitch.widthMeters', -5],
  ['halves', []],
  ['breaks.0.reason.kind', 'inny'],
  ['events.0.kind', 'spalony'],
  ['events.1.seconds', null],
  ['events.1.position.x', undefined],
  ['events.1.result', 'toString'],
  ['events.1.assist.kind', 'inna'],
  ['events.2.approved', 'tak'],
  ['attacks.0.steps.0.to', null],
  ['attacks.0.end.shotId', undefined],
  ['attacks.1.end.reason', 'inny'],
])('zła wartość w polu %s oznacza uszkodzony plik', (path, value) => {
  expect(parseMatchFile(changedFile(path, value))).toEqual({
    error: expect.stringContaining('Nie udało się odczytać'),
  })
})

test('niepasujące czasy nie blokują otwarcia kopii', () => {
  expect(read(changedFile('events.1.seconds', 5)).events[1]!.seconds).toBe(5)
})

test('za duży plik nie jest nawet czytany', async () => {
  const file = new File([], 'film.mp4')
  Object.defineProperty(file, 'size', { value: 2_000_000_000 })

  expect(await openAnalysisFile(file)).toHaveProperty('error')
})

test('nazwa pliku ma datę i drużyny, bez znaków zakazanych w Windows', () => {
  const match = createMatch('mecz-1', '2026-12-28')
  expect(getMatchFileName(match)).toBe('AmpAi 2026-12-28 Gospodarze – Goście.json')

  match.teams.home.name = 'Żółci/Czerwoni: "A"?'
  match.teams.away.name = 'x'.repeat(100)
  expect(getMatchFileName(match)).toBe(
    `AmpAi 2026-12-28 Żółci-Czerwoni- -A-- – ${'x'.repeat(40)}.json`,
  )
})
