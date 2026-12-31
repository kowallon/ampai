import { createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { createMatch } from '../match/match'
import { listMatches, saveMatch } from '../match/matchStore'
import { installFakeYouTube, removeFakeYouTube } from '../player/fakeYouTube'
import { loadRivalBackup, rememberRivalBackup } from './rivalBackupStore'
import { formatRivalFile } from './rivalFile'
import { listRivals, loadRival, saveRival } from './rivalStore'
import { sampleRival } from './sampleRival'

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

const toFile = (rival = sampleRival()) => new File([formatRivalFile(rival)], 'rywal.json')

async function chooseFile(file: File) {
  fireEvent.change(await screen.findByLabelText('Plik analizy'), { target: { files: [file] } })
}

const expectRival = (name = 'Żółci') =>
  screen.findByRole('heading', { name: `${name}: stałe fragmenty` })

test('ten sam przycisk otwiera plik rywala, nie rusza meczów i nie przypomina o kopii', async () => {
  const match = createMatch('mecz', '2026-12-28')
  await saveMatch(match)
  render(<App />, { wrapper: StrictMode })
  await chooseFile(toFile())

  await expectRival()
  expect(location.hash).toBe('#rywal=rywal-1')
  expect(await listRivals()).toEqual([sampleRival()])
  expect(await listMatches()).toEqual([match])
  expect(await loadRivalBackup('rywal-1')).toEqual(sampleRival())
  expect(screen.queryByText(REMINDER)).not.toBeInTheDocument()
})

test('przeciągnięty plik rywala zapisuje się raz', async () => {
  render(<App />, { wrapper: StrictMode })
  await screen.findByLabelText('Plik analizy')
  const put = vi.spyOn(IDBObjectStore.prototype, 'put')
  const event = createEvent.drop(document.body, {
    dataTransfer: { types: ['Files'], files: [toFile()] },
  })
  fireEvent(document.body, event)

  await expectRival()
  expect(event.defaultPrevented).toBe(true)
  // Once the rival and once the memory of its copy.
  expect(put.mock.calls.filter(([value]) => value.id === 'rywal-1')).toHaveLength(2)
  expect(await listRivals()).toHaveLength(1)
})

test.each([
  ['Anuluj', ['Szuka krótkiego słupka']],
  ['Zastąp', ['Nowe wnioski']],
  ['Zachowaj oba', ['Szuka krótkiego słupka', 'Nowe wnioski']],
])('inna wersja analizy czeka na decyzję: %s', async (choice, expected) => {
  await saveRival(sampleRival())
  render(<App />)
  await chooseFile(toFile({ ...sampleRival(), notes: 'Nowe wnioski' }))
  const question = await screen.findByRole('group', { name: /analiza rywala już jest/ })
  expect(await listRivals()).toEqual([sampleRival()])
  expect(within(question).getByText('wnioski trenera')).toBeInTheDocument()

  fireEvent.click(within(question).getByRole('button', { name: choice }))
  if (choice === 'Anuluj') await screen.findByText(/Nic się nie zmieniło/)
  else await expectRival(choice === 'Zastąp' ? 'Żółci' : 'Żółci (2)')
  const notes = (await listRivals()).map((rival) => rival.notes)
  expect(notes.toSorted()).toEqual(expected.toSorted())
  expect((await loadRival('rywal-1'))?.notes).toBe(expected[0])
})

test('analiza innej osoby o tej samej drużynie nie zastępuje własnej', async () => {
  await saveRival(sampleRival())
  render(<App />)
  await chooseFile(toFile(sampleRival('od-kolegi', 'żółci')))

  await expectRival('żółci (2)')
  expect(await loadRival('rywal-1')).toEqual(sampleRival())
})

test('uszkodzony plik rywala niczego nie zmienia', async () => {
  await saveRival(sampleRival())
  render(<App />)
  await chooseFile(new File([formatRivalFile(sampleRival()).replace('"corner"', '"x"')], 'a.json'))

  expect(await screen.findByRole('alert')).toHaveTextContent('Nie udało się odczytać pliku')
  expect(await listRivals()).toEqual([sampleRival()])
})

test('wczytanie nie zabiera trenera z otwartego rywala', async () => {
  await saveRival(sampleRival('inny', 'Czerwoni'))
  render(<App />)
  await chooseFile(toFile())
  location.hash = '#rywal=inny'

  await waitFor(async () => expect(await loadRivalBackup('rywal-1')).toEqual(sampleRival()))
  await expectRival('Czerwoni')
  expect(location.hash).toBe('#rywal=inny')
})

test('przypomnienie znika po pobraniu i wraca po zmianie', async () => {
  await saveRival(sampleRival())
  history.replaceState(null, '', '/#rywal=rywal-1')
  render(<App />, { wrapper: StrictMode })
  await screen.findByText(REMINDER)
  fireEvent.click(screen.getByRole('button', { name: /^Pobierz plik/ }))

  expect(screen.queryByText(REMINDER)).not.toBeInTheDocument()
  expect(await downloads[0]!.text()).toBe(formatRivalFile(sampleRival()))
  await waitFor(async () => expect(await loadRivalBackup('rywal-1')).toEqual(sampleRival()))
  fireEvent.click(screen.getByRole('button', { name: 'Dodaj mecz' }))
  expect(await screen.findByText(REMINDER)).toBeInTheDocument()
})

test('usunięcie rywala zapomina też jego kopię', async () => {
  await saveRival(sampleRival())
  await rememberRivalBackup(sampleRival())
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Usuń analizę: Żółci' }))
  fireEvent.click(screen.getByRole('button', { name: 'Tak, usuń' }))

  await waitFor(async () => expect(await loadRivalBackup('rywal-1')).toBeNull())
})
