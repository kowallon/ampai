import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { installFakeYouTube, removeFakeYouTube } from '../player/fakeYouTube'
import { createMatch, type Match } from './match'
import { listMatches, loadMatch, saveMatch } from './matchStore'

beforeEach(() => {
  history.replaceState(null, '', '/')
  installFakeYouTube()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  removeFakeYouTube()
})

function type(field: HTMLElement, value: string) {
  fireEvent.change(field, { target: { value } })
}

function team(name: 'Gospodarze' | 'Goście') {
  return within(screen.getByRole('group', { name }))
}

async function openNewMatch() {
  render(<App />, { wrapper: StrictMode })
  fireEvent.click(screen.getByRole('button', { name: 'Nowy mecz' }))
  await screen.findByText('Zapisano')
}

/** Like refreshing the page: only the address and the database stay. */
function refresh() {
  cleanup()
  render(<App />, { wrapper: StrictMode })
}

async function savedMatch(): Promise<Match> {
  const matches = await listMatches()
  expect(matches).toHaveLength(1)
  return matches[0]!
}

function failWrites() {
  return vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
    throw new DOMException('Brak miejsca', 'QuotaExceededError')
  })
}

test('pusta lista mówi, że nie ma meczów', async () => {
  render(<App />)

  expect(await screen.findByText('Nie ma jeszcze żadnego meczu.')).toBeInTheDocument()
})

test('po odświeżeniu wracają ten sam mecz i wszystkie dane', async () => {
  await openNewMatch()
  type(screen.getByLabelText(/link do nagrania/i), 'https://youtu.be/abc_DEF-123?t=275')
  type(screen.getByLabelText('Data'), '2026-11-30')
  type(screen.getByLabelText('Rozgrywki'), 'Liga')
  type(team('Gospodarze').getByLabelText('Nazwa drużyny'), 'Czerwoni')
  type(team('Gospodarze').getByLabelText('Numery zawodników'), '1, 7, 10')
  type(team('Gospodarze').getByLabelText('Gole'), '2')
  type(team('Goście').getByLabelText('Nazwa drużyny'), 'Niebiescy')
  type(team('Goście').getByLabelText('Numery zawodników'), '7')
  type(team('Goście').getByLabelText('Gole'), '0')
  type(screen.getByLabelText('Długość połowy (min)'), '25')
  type(screen.getByLabelText('Długość boiska (m)'), '57,5')
  type(screen.getByLabelText('Szerokość boiska (m)'), '38')
  await screen.findByText('Zapisano')
  refresh()

  expect(
    await screen.findByRole('heading', { name: 'Czerwoni – Niebiescy 2:0' }),
  ).toBeInTheDocument()
  expect(screen.getByLabelText(/link do nagrania/i)).toHaveValue(
    'https://www.youtube.com/watch?v=abc_DEF-123&t=275s',
  )
  expect(screen.getByRole('region', { name: 'Nagranie' })).toBeInTheDocument()
  expect(screen.getByLabelText('Data')).toHaveValue('2026-11-30')
  expect(screen.getByLabelText('Rozgrywki')).toHaveValue('Liga')
  expect(team('Gospodarze').getByLabelText('Numery zawodników')).toHaveValue('1, 7, 10')
  expect(team('Goście').getByLabelText('Numery zawodników')).toHaveValue('7')
  expect(team('Goście').getByLabelText('Gole')).toHaveValue('0')
  expect(screen.getByLabelText('Długość połowy (min)')).toHaveValue('25')
  expect(screen.getByLabelText('Długość boiska (m)')).toHaveValue('57,5')
  expect(screen.getByLabelText('Szerokość boiska (m)')).toHaveValue('38')
})

test('własną drużyną są gospodarze, a wybór gości zostaje po odświeżeniu', async () => {
  await openNewMatch()
  const ownTeam = (name: string) =>
    within(screen.getByRole('group', { name: 'Moja drużyna' })).getByRole('button', { name })
  expect(ownTeam('Gospodarze')).toHaveAttribute('aria-pressed', 'true')

  type(team('Goście').getByLabelText('Nazwa drużyny'), 'Niebiescy')
  fireEvent.click(ownTeam('Niebiescy'))
  await screen.findByText('Zapisano')
  expect((await savedMatch()).ownTeam).toBe('away')
  refresh()

  await screen.findByRole('group', { name: 'Moja drużyna' })
  expect(ownTeam('Niebiescy')).toHaveAttribute('aria-pressed', 'true')
  expect(ownTeam('Gospodarze')).toHaveAttribute('aria-pressed', 'false')
})

test('błędna liczba zostaje w polu, a w bazie jest ostatnia poprawna', async () => {
  await openNewMatch()
  const halfMinutes = screen.getByLabelText('Długość połowy (min)')
  type(halfMinutes, '25')
  type(halfMinutes, '0')
  type(screen.getByLabelText('Rozgrywki'), 'Liga')
  await screen.findByText('Zapisano')

  expect(halfMinutes).toHaveValue('0')
  expect(screen.getByRole('alert')).toHaveTextContent(/więcej niż 0.*nie zapisano/i)
  expect(await savedMatch()).toMatchObject({ halfMinutes: 25, competition: 'Liga' })

  type(halfMinutes, '20')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

test('numer powtórzony w drużynie jest odrzucany, a w dwóch drużynach może być ten sam', async () => {
  await openNewMatch()
  type(team('Gospodarze').getByLabelText('Numery zawodników'), '7')
  type(team('Goście').getByLabelText('Numery zawodników'), '7')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()

  type(team('Goście').getByLabelText('Numery zawodników'), '7, 10, 7')
  expect(screen.getByRole('alert')).toHaveTextContent('Numer 7 powtarza się')
  await screen.findByText('Zapisano')
  expect((await savedMatch()).teams.away.players).toEqual([{ number: 7, position: null }])
})

test('nieudany zapis daje ostrzeżenie, a dane zostają także po powrocie na ekran', async () => {
  await openNewMatch()
  const id = (await savedMatch()).id
  const put = failWrites()
  type(screen.getByLabelText('Rozgrywki'), 'Liga')

  expect(await screen.findByText(/nie udało się zapisać zmian/i)).toBeInTheDocument()
  expect(screen.getByLabelText('Rozgrywki')).toHaveValue('Liga')
  expect(screen.queryByText('Zapisano')).not.toBeInTheDocument()

  location.hash = ''
  await screen.findByRole('heading', { name: 'Mecze' })
  location.hash = `#mecz=${id}`
  expect(await screen.findByLabelText('Rozgrywki')).toHaveValue('Liga')
  await screen.findByText(/nie udało się zapisać zmian/i)

  put.mockRestore()
  fireEvent.click(screen.getByRole('button', { name: 'Zapisz ponownie' }))
  expect(await screen.findByText('Zapisano')).toBeInTheDocument()
  expect((await savedMatch()).competition).toBe('Liga')
})

test('lista pokazuje mecze, otwiera je i usuwa dopiero po potwierdzeniu', async () => {
  await saveMatch({ ...createMatch('a', '2026-11-30'), competition: 'Liga' })
  await saveMatch(createMatch('b', '2026-12-28'))
  render(<App />)

  const remove = await screen.findByRole('button', { name: /usuń.*30\.11\.2026/i })
  expect(screen.getByText('30.11.2026, Liga')).toBeInTheDocument()
  fireEvent.click(remove)
  fireEvent.click(screen.getByRole('button', { name: 'Anuluj' }))
  expect(await listMatches()).toHaveLength(2)

  fireEvent.click(screen.getByRole('button', { name: /usuń.*30\.11\.2026/i }))
  fireEvent.click(screen.getByRole('button', { name: 'Tak, usuń' }))
  await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(1))
  expect((await savedMatch()).id).toBe('b')

  fireEvent.click(screen.getByRole('link', { name: 'Gospodarze – Goście' }))
  expect(await screen.findByLabelText('Data')).toHaveValue('2026-12-28')
})

test('nieudane usunięcie zostawia mecz na liście', async () => {
  await saveMatch(createMatch('a', '2026-11-30'))
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: /usuń/i }))
  vi.spyOn(IDBObjectStore.prototype, 'delete').mockImplementation(() => {
    throw new DOMException('Błąd', 'UnknownError')
  })
  fireEvent.click(screen.getByRole('button', { name: 'Tak, usuń' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('Nie udało się usunąć meczu')
  expect(screen.getAllByRole('listitem')).toHaveLength(1)
})

test('adres nieistniejącego meczu daje komunikat i drogę powrotu', async () => {
  history.replaceState(null, '', '/#mecz=nie-ma')
  render(<App />)

  expect(await screen.findByRole('alert')).toHaveTextContent('Tego meczu nie ma')
  expect(screen.getByRole('link', { name: /lista meczów/i })).toBeInTheDocument()
})

test('nazwa drużyny ma podpowiedzi z innych meczów, ale można wpisać nową', async () => {
  const other = createMatch('b', '2026-11-30')
  other.teams.home.name = 'Czerwoni'
  other.teams.away.name = 'Niebiescy'
  const current = createMatch('a', '2026-12-28')
  current.teams.away.name = 'czerwoni'
  await saveMatch(other)
  await saveMatch(current)
  history.replaceState(null, '', '/#mecz=a')
  render(<App />)
  const field = (await screen.findAllByLabelText('Nazwa drużyny'))[0] as HTMLInputElement
  await waitFor(() => expect(field.list).not.toBeNull())

  expect([...field.list!.options].map(({ value }) => value)).toEqual(['Czerwoni', 'Niebiescy'])
  type(field, 'Zieloni')
  await waitFor(async () => expect((await loadMatch('a'))?.teams.home.name).toBe('Zieloni'))
})
