import { expect, test } from 'vitest'
import { createRival, RIVAL_FORMAT_VERSION, withFreeName, type Rival } from './rival'
import { needsRivalBackup } from './rivalBackupStore'
import { formatRivalFile, getRivalFileName, parseRivalFile } from './rivalFile'
import { sampleRival } from './sampleRival'

/** Files kept exactly as each version saved them. Never edit them; add a new one for a new version. */
const SAVED_FILES = import.meta.glob<string>('./savedFiles/version-*.json', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const VERSIONS = Array.from({ length: RIVAL_FORMAT_VERSION }, (_, index) => index + 1)

function savedFile(version: number): string {
  const text = SAVED_FILES[`./savedFiles/version-${version}.json`]
  if (!text) throw new Error(`Brakuje przykładowego pliku w wersji ${version}`)
  return text
}

function read(text: string): Rival {
  const parsed = parseRivalFile(text)
  if ('error' in parsed) throw new Error(parsed.error)
  return parsed.value
}

/** The newest saved file with one value changed; undefined removes it. */
function changedFile(path: string, value: unknown): string {
  const file = JSON.parse(savedFile(RIVAL_FORMAT_VERSION))
  const keys = path.split('.')
  const last = keys.pop()!
  const parent = keys.reduce<any>((current, key) => current[key], file.rival)
  expect(parent).toHaveProperty(last)
  parent[last] = value
  return JSON.stringify(file)
}

test('zapis i odczyt dają identyczne dane, także gdy analiza jest pusta', () => {
  expect(read(formatRivalFile(sampleRival()))).toEqual(sampleRival())
  expect(read(formatRivalFile(createRival('a', 'Żółci')))).toEqual(createRival('a', 'Żółci'))
})

test.each(VERSIONS)('plik w wersji %i otwiera się i niczego nie traci', (version) => {
  const { rival } = JSON.parse(savedFile(version))
  expect(rival.formatVersion).toBe(version)
  expect(read(savedFile(version))).toMatchObject({ ...rival, formatVersion: RIVAL_FORMAT_VERSION })
})

test('plik z nowszej wersji ma własny komunikat', () => {
  expect(parseRivalFile(changedFile('formatVersion', RIVAL_FORMAT_VERSION + 1))).toEqual({
    error: expect.stringContaining('nowszej wersji'),
  })
})

test.each([
  ['id', 'a/b'],
  ['name', ' '],
  ['matches', {}],
  ['matches.0.video.videoId', '"><script>'],
  ['matches.0.pitch.widthMeters', 0],
  ['setPieces.0.matchId', undefined],
  ['setPieces.0.kind', 'penalty'],
  ['setPieces.0.ball.x', null],
  ['setPieces.0.attackers.0.number', '7'],
  ['setPieces.0.passes.0.kind', 'dribble'],
  ['setPieces.0.ending.kind', 'inne'],
  ['setPieces.0.ending.shot.result', 'toString'],
  ['setPieces.1.approved', 'tak'],
  ['notes', null],
])('zła wartość w polu %s oznacza uszkodzony plik', (path, value) => {
  expect(parseRivalFile(changedFile(path, value))).toEqual({
    error: expect.stringContaining('Nie udało się odczytać'),
  })
})

test('informacja o ręce bramkarza nie wchodzi do danych, nawet z ręcznie zmienionego pliku', () => {
  const file = JSON.parse(savedFile(1))
  file.rival.setPieces[0].ending.shot.goalkeeperHand = 'left'
  expect(JSON.stringify(read(JSON.stringify(file)))).not.toContain('goalkeeperHand')
})

test('nazwa pliku ma drużynę i dzień, bez znaków zakazanych w Windows', () => {
  expect(getRivalFileName({ name: 'Żółci/Łódź?' }, '2026-12-31')).toBe(
    'AmpAi stałe fragmenty Żółci-Łódź- 2026-12-31.json',
  )
})

test('zajęta nazwa dostaje pierwszy wolny numer, a własna zostaje', () => {
  const rivals = [createRival('a', 'Żółci'), createRival('b', 'żółci (2)')]
  expect(withFreeName(createRival('c', 'ŻÓŁCI'), rivals).name).toBe('ŻÓŁCI (3)')
  expect(withFreeName(createRival('a', 'Żółci'), rivals).name).toBe('Żółci')
})

test('sama nazwa nie wymaga kopii, a pierwszy mecz już tak', () => {
  expect(needsRivalBackup(createRival('a', 'Żółci'), null)).toBe(false)
  expect(needsRivalBackup(sampleRival(), null)).toBe(true)
  expect(needsRivalBackup(sampleRival(), sampleRival())).toBe(false)
})
