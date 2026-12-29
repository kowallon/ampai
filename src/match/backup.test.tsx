import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { installFakeYouTube, removeFakeYouTube } from '../player/fakeYouTube'
import { isSameData, loadBackup, needsBackup, rememberBackup } from './backupStore'
import { createMatch, type Match } from './match'
import { formatMatchFile } from './matchFile'
import { listMatches, loadMatch, saveMatch } from './matchStore'

const REMINDER = 'Zmiany bez kopii w pliku'
let downloads: Blob[]

beforeEach(() => {
  history.replaceState(null, '', '/')
  installFakeYouTube()
  downloads = []
  // jsdom can neither create such addresses nor download files.
  URL.createObjectURL = (blob) => {
    downloads.push(blob as Blob)
    return 'blob:test'
  }
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
  removeFakeYouTube()
})

function namedMatch(competition = 'Liga'): Match {
  const match = createMatch('mecz-1', '2026-12-28')
  match.teams.home.name = 'Czerwoni'
  match.teams.away.name = 'Niebiescy'
  return { ...match, competition }
}

async function chooseFile(text: string) {
  const input = await screen.findByLabelText('Plik analizy')
  fireEvent.change(input, { target: { files: [new File([text], 'mecz.json')] } })
}

async function openMatch() {
  history.replaceState(null, '', '/#mecz=mecz-1')
  render(<App />, { wrapper: StrictMode })
  await screen.findByLabelText('Rozgrywki')
}

function failWrites() {
  return vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
    throw new DOMException('Brak miejsca', 'QuotaExceededError')
  })
}

test('przypomnienie znika po pobraniu, wraca po zmianie i pamięta kopię po odświeżeniu', async () => {
  await saveMatch(namedMatch())
  await openMatch()
  await screen.findByText(REMINDER)

  fireEvent.click(screen.getByRole('button', { name: /pobierz plik/i }))
  expect(screen.queryByText(REMINDER)).not.toBeInTheDocument()
  expect(screen.getByText(/uważaj, komu ją wysyłasz/)).toBeInTheDocument()
  expect(await downloads[0]!.text()).toBe(formatMatchFile(namedMatch()))
  await waitFor(async () => expect(await loadBackup('mecz-1')).toEqual(namedMatch()))

  fireEvent.change(screen.getByLabelText('Rozgrywki'), { target: { value: 'Puchar' } })
  expect(await screen.findByText(REMINDER)).toBeInTheDocument()
  await waitFor(async () => expect((await loadMatch('mecz-1'))?.competition).toBe('Puchar'))

  location.hash = ''
  await screen.findByRole('heading', { name: 'Mecze' })
  expect(await screen.findByText(REMINDER)).toBeInTheDocument()
})

test('lista nie przypomina o meczu, który ma aktualną kopię', async () => {
  await saveMatch(namedMatch())
  await saveMatch({ ...namedMatch(), id: 'mecz-2' })
  await rememberBackup(namedMatch())
  render(<App />)

  expect(await screen.findAllByRole('button', { name: /pobierz plik/i })).toHaveLength(2)
  await screen.findByText(REMINDER)
  expect(screen.getAllByText(REMINDER)).toHaveLength(1)
})

test('pusty nowy mecz nie potrzebuje kopii, a wypełniony potrzebuje', () => {
  expect(needsBackup(createMatch('a', '2026-12-28'), null)).toBe(false)
  expect(needsBackup(namedMatch(), null)).toBe(true)
  expect(needsBackup(namedMatch(), namedMatch())).toBe(false)
})

test('porównanie danych pomija kolejność pól, ale nie kolejność na liście', () => {
  expect(isSameData({ a: 1, b: [1, { c: null }] }, { b: [1, { c: null }], a: 1 })).toBe(true)
  expect(isSameData([1, 2], [2, 1])).toBe(false)
  expect(isSameData({ a: 1 }, { a: 1, b: null })).toBe(false)
  expect(isSameData({ a: undefined }, { b: undefined })).toBe(false)
  expect(isSameData([], {})).toBe(false)
  expect(isSameData(null, {})).toBe(false)
})

test('gdy zapis w przeglądarce nie działa, do pliku trafiają najnowsze dane z ekranu', async () => {
  await saveMatch(namedMatch())
  await openMatch()
  failWrites()
  fireEvent.change(screen.getByLabelText('Rozgrywki'), { target: { value: 'Puchar' } })
  await screen.findByText(/nie udało się zapisać zmian/i)
  fireEvent.click(screen.getByRole('button', { name: /pobierz plik/i }))

  expect(await downloads[0]!.text()).toContain('Puchar')
})

test('nowy mecz z pliku pojawia się na liście i nie wymaga kopii', async () => {
  render(<App />)
  await chooseFile(formatMatchFile(namedMatch()))

  expect(await screen.findByRole('link', { name: 'Czerwoni – Niebiescy' })).toBeInTheDocument()
  expect(screen.getByText(/Wczytano mecz/)).toBeInTheDocument()
  expect(await listMatches()).toEqual([namedMatch()])
  expect(await loadBackup('mecz-1')).toEqual(namedMatch())
  expect(screen.queryByText(REMINDER)).not.toBeInTheDocument()
})

test('ten sam mecz z pliku nie wywołuje pytania', async () => {
  await saveMatch(namedMatch())
  render(<App />)
  await chooseFile(formatMatchFile(namedMatch()))

  await screen.findByText(/Wczytano mecz/)
  expect(await listMatches()).toEqual([namedMatch()])
})

test.each([
  ['Anuluj', ['Liga']],
  ['Zastąp', ['Puchar']],
  ['Zachowaj oba', ['Liga', 'Puchar']],
])('inna wersja meczu czeka na decyzję: %s', async (choice, expected) => {
  await saveMatch(namedMatch())
  render(<App />)
  await chooseFile(formatMatchFile(namedMatch('Puchar')))
  const question = await screen.findByRole('group', { name: 'Ten mecz już jest w przeglądarce' })
  expect(await listMatches()).toEqual([namedMatch()])
  expect(within(question).getByText('rozgrywki')).toBeInTheDocument()

  fireEvent.click(within(question).getByRole('button', { name: choice }))
  await screen.findByText(choice === 'Anuluj' ? /Nic się nie zmieniło/ : /Wczytano mecz/)
  const saved = await listMatches()
  expect(saved.map(({ competition }) => competition).sort()).toEqual(expected)
  expect(new Set(saved.map(({ id }) => id)).size).toBe(expected.length)
  expect((await loadMatch('mecz-1'))?.competition).toBe(expected[0])
})

test('zły plik daje komunikat i niczego nie zmienia', async () => {
  await saveMatch(namedMatch())
  render(<App />)
  await chooseFile('{"application":')

  expect(await screen.findByRole('alert')).toHaveTextContent('Nie udało się odczytać pliku')
  expect(await listMatches()).toEqual([namedMatch()])
})

test('nieudany zapis meczu z pliku daje komunikat', async () => {
  await saveMatch(namedMatch())
  render(<App />)
  await screen.findByRole('link', { name: 'Czerwoni – Niebiescy' })
  const put = failWrites()
  await chooseFile(formatMatchFile({ ...namedMatch(), id: 'mecz-2' }))

  expect(await screen.findByText(/Nie udało się zapisać meczu z pliku/)).toBeInTheDocument()
  put.mockRestore()
  expect(await listMatches()).toEqual([namedMatch()])
})

test('„Zastąp” wygrywa z niezapisaną wersją tego meczu', async () => {
  await saveMatch(namedMatch())
  await openMatch()
  const put = failWrites()
  fireEvent.change(screen.getByLabelText('Rozgrywki'), { target: { value: 'Niezapisane' } })
  await screen.findByText(/nie udało się zapisać zmian/i)
  location.hash = ''
  await screen.findByRole('heading', { name: 'Mecze' })
  put.mockRestore()

  // The file is the same as the saved version, but not as the newest one.
  await chooseFile(formatMatchFile(namedMatch()))
  fireEvent.click(await screen.findByRole('button', { name: 'Zastąp' }))
  await screen.findByText(/Wczytano mecz/)
  location.hash = '#mecz=mecz-1'
  expect(await screen.findByLabelText('Rozgrywki')).toHaveValue('Liga')
})
