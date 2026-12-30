import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createRef, StrictMode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import type { Match } from '../match/match'
import { deleteMatch, listMatches, saveMatch } from '../match/matchStore'
import { FakePlayer, installFakeYouTube, removeFakeYouTube } from '../player/fakeYouTube'
import { sampleAttack, sampleMatch, sampleShot } from './sampleMatches'
import { TeamScreen } from './TeamScreen'

const NAME = 'Żółci / Łódź'
const video = (videoId: string) => ({ videoId, startSeconds: 0 })

/** The team has 3 shots and 2 attacks; its rivals have 2 shots and 1 attack. */
const first = sampleMatch('pierwszy', '2026-10-01', NAME, 'Czerwoni', {
  video: video('film_1'),
  pitch: { lengthMeters: 50, widthMeters: 30 },
  events: [
    sampleShot('s1', 'home', 100, { result: 'goal', aim: 0, aimHeight: 10 }),
    sampleShot('s2', 'home', 200),
    sampleShot('s3', 'away', 300),
  ],
  attacks: [
    sampleAttack('a1', 'home', 90, {
      end: { kind: 'shot', shotId: 's1' },
      steps: [{ kind: 'ground-pass', to: { x: 80, y: 50 }, playerNumber: 5 }],
    }),
  ],
})
const second = sampleMatch('drugi', '2026-11-01', 'Niebiescy', NAME.toUpperCase(), {
  video: video('film_2'),
  events: [sampleShot('s1', 'away', 1600), sampleShot('s2', 'home', 1700, { result: 'missed' })],
  attacks: [sampleAttack('a1', 'away', 1590), sampleAttack('a2', 'home', 1690)],
})
const noVideo = sampleMatch('trzeci', '2026-09-01', NAME, 'Czerwoni')

beforeEach(async () => {
  installFakeYouTube()
  history.replaceState(null, '', `/#druzyna=${encodeURIComponent(NAME)}`)
  for (const { id } of await listMatches()) await deleteMatch(id)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  removeFakeYouTube()
})

async function open(matches: Match[] = [first, second, noVideo]) {
  for (const match of matches) await saveMatch(match)
  render(<App />, { wrapper: StrictMode })
  await screen.findByRole('region', { name: 'Mapa strzałów' })
}

const region = (name: string) => within(screen.getByRole('region', { name }))
const status = (name: string) => region(name).getByRole('status')
const choose = (group: string, name: string) =>
  fireEvent.click(within(screen.getByRole('group', { name: group })).getByRole('button', { name }))
const shotMarks = () => [...document.querySelectorAll('g.shot')]
const starts = () => [...document.querySelectorAll('circle.shot-target.shot')]
const cards = () => region('Kluczowe akcje').queryAllByRole('button', { name: /połowa, minuta/ })
/** The newest player that is still on the screen. */
const player = () => FakePlayer.last

test('ze strony głównej wchodzi się na mapy drużyny', async () => {
  history.replaceState(null, '', '/')
  for (const match of [first, second, noVideo]) await saveMatch(match)
  render(<App />)
  const teams = within(await screen.findByRole('region', { name: 'Drużyny' }))

  expect(teams.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
    'Czerwoni2 mecze',
    'Niebiescy1 mecz',
    `${NAME.toUpperCase()}3 mecze`,
  ])
  expect(teams.getAllByRole('link')[2]).toHaveAttribute(
    'href',
    `#druzyna=${encodeURIComponent(NAME.toUpperCase())}`,
  )
})

test('mapy podają podstawę i zmieniają się z rywalem i perspektywą', async () => {
  await open()
  expect(status('Mapa strzałów')).toHaveTextContent('3 mecze, pokazane 3 z 3 strzałów.')
  expect(status('Kluczowe akcje')).toHaveTextContent('3 mecze, pokazane 2 z 2 akcji.')
  expect(shotMarks()).toHaveLength(3)

  choose('Rywal', 'Niebiescy')
  expect(status('Mapa strzałów')).toHaveTextContent('1 mecz, pokazane 1 z 1 strzału.')
  expect(cards()).toHaveLength(1)

  choose('Czyje akcje', 'Akcje rywali przeciw niej')
  expect(shotMarks()[0]).toHaveTextContent(/Niebiescy – .*01\.11\.2026.*Strzał · Niebiescy.*Niecelny/)
  choose('Rywal', 'Wszyscy')
  expect(status('Mapa strzałów')).toHaveTextContent('pokazane 2 z 2 strzałów')
})

test('zmiana rywala, perspektywy lub filtra zdejmuje z mapy wybrany strzał i przebieg', async () => {
  await open()
  const pick = () => {
    fireEvent.click(shotMarks()[0]!)
    fireEvent.click(starts()[0]!)
    expect(status('Mapa strzałów')).toHaveTextContent('pokazane 1 z 3')
    expect(status('Kluczowe akcje')).toHaveTextContent('Przebieg:')
  }
  pick()
  choose('Rywal', 'Czerwoni')
  expect(status('Mapa strzałów')).toHaveTextContent('2 mecze, pokazane 2 z 2')
  choose('Rywal', 'Wszyscy')
  expect(status('Mapa strzałów')).toHaveTextContent('pokazane 3 z 3')
  expect(status('Kluczowe akcje')).not.toHaveTextContent('Przebieg:')

  pick()
  choose('Czyje akcje', 'Akcje rywali przeciw niej')
  choose('Czyje akcje', 'Akcje drużyny')
  expect(status('Mapa strzałów')).toHaveTextContent('pokazane 3 z 3')

  pick()
  choose('Wynik strzału', 'Celne')
  expect(status('Mapa strzałów')).toHaveTextContent('pokazane 3 z 3 strzałów. Filtry: wynik: Celne.')
  // The filters of shots do not touch the attacks.
  expect(status('Kluczowe akcje')).toHaveTextContent('Przebieg:')
})

test('filtry strzałów i akcji są niezależne, a pusty wynik ma komunikat', async () => {
  await open()
  choose('Wynik strzału', 'Niecelne')
  expect(screen.getByText('Brak strzałów w tym widoku.')).toBeInTheDocument()
  expect(cards()).toHaveLength(2)

  choose('Efekt akcji', 'Gole')
  expect(cards()).toHaveLength(1)
  choose('Efekt akcji', 'Strzały bez gola')
  expect(screen.getByText('Brak akcji w tym widoku.')).toBeInTheDocument()
  expect(status('Mapa strzałów')).toHaveTextContent('pokazane 0 z 3')

  fireEvent.click(region('Mapa strzałów').getByRole('button', { name: 'Pokaż wszystkie' }))
  expect(shotMarks()).toHaveLength(3)
  expect(status('Kluczowe akcje')).toHaveTextContent('pokazane 0 z 2')
})

test('linia strzału trafia w słupek na wspólnym boisku, choć mecz miał inne wymiary', async () => {
  await open()
  // The newest match has the pitch 60 × 40 m, so the left post is 2.5 m above its middle.
  const line = document.querySelector('.shot-map .pitch-shot-line')!
  expect([line.getAttribute('x2'), line.getAttribute('y2')]).toEqual(['60', '17.5'])
  expect(screen.getByText(/różne wymiary.*60 × 40 m/)).toBeInTheDocument()

  choose('Rywal', 'Niebiescy')
  expect(screen.queryByText(/różne wymiary/)).not.toBeInTheDocument()
})

test('ten sam wybór widać na mapie początków i na karcie, a przebieg jest pełny', async () => {
  await open()
  const map = () => document.querySelector('figure .pitch-attack')!
  fireEvent.click(cards()[1]!)
  expect(cards()[1]).toHaveAttribute('aria-current', 'true')
  expect(map().querySelectorAll('.attack-step path')).not.toHaveLength(0)
  expect(map().querySelector('.shot-goal')).toBeInTheDocument()

  // Both attacks start in the same place. This one has no steps and no shot.
  fireEvent.click(cards()[0]!)
  expect(cards()[0]).toHaveAttribute('aria-current', 'true')
  expect(cards()[1]).not.toHaveAttribute('aria-current')
  expect(map().querySelector('.attack-step')).not.toBeInTheDocument()
  expect(starts()).toHaveLength(2)

  fireEvent.click(screen.getByRole('button', { name: 'Ukryj przebieg' }))
  expect(cards()[0]).not.toHaveAttribute('aria-current')
})

test('film włącza się w wybranej chwili, a druga akcja z tego meczu tylko go przewija', async () => {
  await open()
  expect(screen.queryByRole('region', { name: 'Nagranie' })).not.toBeInTheDocument()
  fireEvent.click(cards()[1]!)
  expect(screen.getByText(/01\.10\.2026, 1\. połowa, minuta 2/)).toBeInTheDocument()
  await waitFor(() => expect(player().options.videoId).toBe('film_1'))
  const opened = player()
  // Chosen while the video is still loading: only the last one counts. Goals are drawn last.
  fireEvent.click(shotMarks()[1]!)
  fireEvent.click(region('Mapa strzałów').getByRole('button', { name: 'Pokaż wszystkie' }))
  opened.ready()
  expect(opened.seeks.at(-1)).toBe(200)
  expect(opened.state).toBe(1)

  fireEvent.click(cards()[1]!)
  expect(opened.seeks.at(-1)).toBe(90)
  expect(player()).toBe(opened)
  expect(opened.destroyed).toBe(false)
})

test('szybkie kliknięcie akcji z dwóch meczów włącza drugi film, a filtry i skróty zostają', async () => {
  await open()
  choose('Efekt akcji', 'Wszystkie')
  choose('Wynik strzału', 'Celne')
  fireEvent.click(cards()[1]!)
  fireEvent.click(cards()[0]!)
  await waitFor(() => expect(player().options.videoId).toBe('film_2'))
  player().ready()

  expect(player().seeks.at(-1)).toBe(1590)
  expect(status('Mapa strzałów')).toHaveTextContent('Filtry: wynik: Celne')
  act(() => player().pauseVideo())
  fireEvent.keyDown(document.body, { key: ' ' })
  expect(player().state).toBe(1)
})

test('mecz bez linku i usunięty film dają komunikat, a mapy działają dalej', async () => {
  await open([{ ...first, video: null }, second])
  fireEvent.click(cards()[1]!)
  expect(screen.getByText(/nie ma linku do nagrania/)).toBeInTheDocument()

  fireEvent.click(cards()[0]!)
  await waitFor(() => expect(player().options.videoId).toBe('film_2'))
  player().fail(100)
  expect(screen.getByText(/usunięty albo jest prywatny/)).toBeInTheDocument()
  fireEvent.click(cards()[1]!)
  expect(screen.getByText(/nie ma linku do nagrania/)).toBeInTheDocument()
  expect(shotMarks()).toHaveLength(3)
})

test('nieznana drużyna i mecz z dwiema takimi samymi nazwami mają komunikat', async () => {
  await saveMatch(sampleMatch('dwa', '2026-10-01', NAME, NAME))
  render(<App />)
  expect(await screen.findByText(/obie drużyny nazywają się tak samo: 1/)).toBeInTheDocument()
  expect(screen.queryByRole('region', { name: 'Mapa strzałów' })).not.toBeInTheDocument()
  cleanup()

  history.replaceState(null, '', '/#druzyna=Nikt')
  render(<App />)
  expect(await screen.findByRole('alert')).toHaveTextContent(/nie ma meczu tej drużyny/)
})

test('niezapisana jeszcze zmiana w meczu jest na mapie', async () => {
  await saveMatch(first)
  const unsavedRef = { ...createRef<Match>(), current: { ...first, events: [first.events[0]!] } }
  render(<TeamScreen name={NAME} unsavedRef={unsavedRef} />)
  expect(await screen.findByText(/pokazane 1 z 1 strzału/)).toBeInTheDocument()
})

const scattered = (count: number, result: 'saved' | 'own-goal' = 'saved') =>
  Array.from({ length: count }, (_, index) =>
    sampleShot(`${result}-${index}`, 'home', 100 + index, {
      result,
      position: { x: 60 + index * 5, y: 40 },
      aim: result === 'saved' ? 50 : null,
    }),
  )
const heat = () => document.querySelector('.shot-map .heatmap')

test('heatmapa zależy od filtrów i rywala, a jej punkty nadal da się kliknąć', async () => {
  const rival = sampleMatch('czwarty', '2026-08-01', NAME, 'Biali', { events: scattered(6) })
  await open([rival, first])
  const mapView = region('Mapa strzałów').getByRole('button', { name: 'Heatmapa' })
  expect(heat()).not.toBeInTheDocument()
  fireEvent.click(mapView)
  const drawn = () => heat()!.innerHTML
  const all = drawn()
  expect(document.querySelector('.shot-map svg')).toHaveAccessibleName(/Heatmapa, liczba strzałów: 8$/)
  expect(document.querySelector('.shot-map .pitch-shot-line')).not.toBeInTheDocument()

  // The chosen shot is marked, and the stain and the other points stay. The first one has no aim.
  fireEvent.click(shotMarks()[1]!)
  expect(shotMarks()).toHaveLength(8)
  expect(document.querySelectorAll('.shot-chosen-ring')).toHaveLength(1)
  expect(document.querySelectorAll('.shot-map .pitch-shot-line')).toHaveLength(1)
  expect(drawn()).toBe(all)

  choose('Rywal', 'Biali')
  expect(drawn()).not.toBe(all)
  choose('Wynik strzału', 'Gole')
  expect(heat()).not.toBeInTheDocument()
  expect(region('Mapa strzałów').getByRole('note')).toHaveTextContent('Za mało strzałów na heatmapę: 0')
})

test('samobój nie wchodzi do heatmapy, ale zostaje punktem', async () => {
  await open([sampleMatch('a', '2026-08-01', NAME, 'Biali', { events: [...scattered(4), ...scattered(1, 'own-goal')] })])
  fireEvent.click(region('Mapa strzałów').getByRole('button', { name: 'Heatmapa' }))

  expect(screen.getByRole('note')).toHaveTextContent('Za mało strzałów na heatmapę: 4')
  expect(shotMarks()).toHaveLength(5)
  expect(status('Mapa strzałów')).toHaveTextContent('w tym samobóje rywala: 1')
})

test('początki akcji mają własną heatmapę, niezależną od mapy strzałów', async () => {
  const attacks = Array.from({ length: 5 }, (_, index) => sampleAttack(`a${index}`, 'home', 100 + index))
  await open([sampleMatch('a', '2026-08-01', NAME, 'Biali', { attacks })])
  fireEvent.click(region('Kluczowe akcje').getByRole('button', { name: 'Heatmapa' }))

  expect(document.querySelectorAll('figure .heatmap')).toHaveLength(1)
  expect(region('Kluczowe akcje').getByRole('img', { name: /Heatmapa, liczba początków akcji: 5$/ })).toBeInTheDocument()
  expect(starts()).toHaveLength(5)
})
