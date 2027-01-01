import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { FakePlayer, installFakeYouTube, removeFakeYouTube } from '../player/fakeYouTube'
import { createMatch, type Attack, type Match, type MatchEvent, type Shot } from './match'
import { loadMatch, saveMatch } from './matchStore'

beforeEach(() => {
  history.replaceState(null, '', '/#mecz=a/raport')
  document.title = 'AmpAi'
  installFakeYouTube()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  removeFakeYouTube()
})

const base = { note: '', source: 'human', approved: true, highlighted: false } as const
const goal: Shot = {
  ...base,
  id: 'gol',
  type: 'shot',
  seconds: 600,
  team: 'home',
  playerNumber: 7,
  position: { x: 90, y: 20 },
  result: 'goal',
  setPieceId: null,
  assist: { kind: 'pass', playerNumber: 10, position: { x: 60, y: 70 } },
  aim: null,
  aimHeight: null,
  goalkeeperHand: null,
}
const secondHalfShot: Shot = {
  ...goal,
  id: 'strzal',
  seconds: 2100,
  position: { x: 80, y: 30 },
  result: 'saved',
  assist: null,
}
const loss: MatchEvent = {
  ...base,
  id: 'strata',
  type: 'dangerous-loss',
  seconds: 700,
  team: 'away',
  playerNumber: 9,
  position: { x: 20, y: 40 },
  result: 'nothing',
}

async function open(changes: Partial<Match> = {}) {
  const match = createMatch('a', '2026-12-28')
  match.video = { videoId: 'abc_DEF-123', startSeconds: 275 }
  Object.assign(match.halves[0], { startSeconds: 275, endSeconds: 1490 })
  Object.assign(match.halves[1], { startSeconds: 2063, endSeconds: 3280 })
  match.teams.home.name = 'Czerwoni'
  match.teams.away.name = 'Niebiescy'
  match.score = { home: 1, away: 0 }
  match.events = [secondHalfShot, loss, goal]
  await saveMatch({ ...match, ...changes })
  render(<App />, { wrapper: StrictMode })
  await screen.findByRole('heading', { name: /^Raport/ })
}

/** Most sections start closed, so tests of their contents open them all first. */
async function openExpanded(changes?: Partial<Match>) {
  await open(changes)
  fireEvent.click(screen.getByRole('button', { name: 'Rozwiń wszystko' }))
}

const region = (name: string) => within(screen.getByRole('region', { name }))
const row = (section: string, name: string) =>
  region(section)
    .getByRole('row', { name: new RegExp(`^${name}`) })
    .textContent

const notes = () => screen.getByRole('textbox', { name: 'Wnioski trenera' })

test('raport pokazuje porównanie drużyn, zawodników i mapy strzałów', async () => {
  await openExpanded()

  // Home: first half, second half, total; then the same for the away team.
  expect(row('Porównanie drużyn', 'Gole')).toBe('Gole101000')
  expect(row('Porównanie drużyn', 'Strzały 1')).toBe('Strzały112000')
  expect(row('Porównanie drużyn', 'Groźne straty')).toBe('Groźne straty000101')
  expect(row('Zawodnicy', '7')).toBe('72100')
  expect(row('Zawodnicy', '10')).toBe('100010')
  expect(row('Skąd padały asysty', 'Prawa strona')).toBe('Prawa strona010')
  expect(
    screen.getByRole('img', { name: 'Mapa strzałów, Czerwoni: Gol: 1, Obroniony: 1' }),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('img', { name: 'Mapa strzałów, Niebiescy: brak strzałów' }),
  ).toBeInTheDocument()
  expect(screen.queryByRole('note')).not.toBeInTheDocument()
})

test('strzały z obu połów są na mapie po tej samej stronie', async () => {
  await openExpanded()
  const map = screen.getByRole('img', { name: /Czerwoni/ })
  const places = [...map.querySelectorAll('.shot')].map((shot) => shot.getAttribute('transform'))

  // 80% and 90% of 60 m; the home team attacks left on the recording in the second half.
  expect(places).toEqual(['translate(48 12)', 'translate(54 8)'])
  expect(map.querySelectorAll('.pitch-arrow')).toHaveLength(1)
})

test('kliknięcie akcji przewija film, a link prowadzi do tej samej sekundy', async () => {
  await openExpanded()
  const highlight = { name: '1. połowa, minuta 6 · Strzał · Czerwoni · nr 7 · Gol · asysta: nr 10' }
  expect(screen.getByRole('button', highlight)).toBeDisabled()
  await waitFor(() => expect(FakePlayer.last.destroyed).toBe(false))
  FakePlayer.last.ready()
  fireEvent.click(screen.getByRole('button', highlight))

  expect(FakePlayer.last.seeks).toEqual([600])
  expect(screen.getByRole('link', { name: 'YouTube 10:00' })).toHaveAttribute(
    'href',
    'https://www.youtube.com/watch?v=abc_DEF-123&t=600s',
  )
})

test('wyróżnione zdarzenia to gole i akcje z gwiazdką, w kolejności nagrania', async () => {
  await openExpanded({ events: [secondHalfShot, { ...loss, highlighted: true, note: 'Zły wybór' }, goal] })
  const items = region('Gole i wyróżnione zdarzenia').getAllByRole('listitem')

  expect(items).toHaveLength(2)
  expect(items[0]).toHaveTextContent('Gol')
  expect(items[1]).toHaveTextContent(/Groźna strata.*Zły wybór/)
})

test('niezgodny wynik i nieuzupełniona asysta dają ostrzeżenia', async () => {
  await openExpanded({ score: { home: 2, away: null }, events: [{ ...goal, assist: null }] })
  const notes = screen.getAllByRole('note').map((note) => note.textContent)

  expect(notes[0]).toMatch(/Zapisane gole \(1:0\).*meczu \(2:\?\)/)
  expect(notes[1]).toMatch(/nieuzupełnioną asystą: 1/)
})

test('samobój zgadza się z wynikiem i jest wyjaśniony', async () => {
  await openExpanded({
    score: { home: 0, away: 1 },
    events: [{ ...goal, team: 'away', result: 'own-goal', playerNumber: null, assist: null }],
  })

  expect(screen.queryByRole('note')).not.toBeInTheDocument()
  expect(row('Porównanie drużyn', 'Gole')).toBe('Gole000101')
  expect(screen.getByText(/samobójach rywala.*Niebiescy: 1/)).toBeInTheDocument()
})

test('raport bez akcji, nazw, wyniku i filmu się otwiera', async () => {
  const empty = createMatch('a', '2026-12-28')
  await openExpanded({ ...empty })

  expect(screen.getAllByText('Brak strzałów.')).toHaveLength(2)
  expect(row('Stałe fragmenty', 'Rożny')).toBe('Rożny000000')
  expect(screen.queryByRole('region', { name: 'Nagranie' })).not.toBeInTheDocument()
})

test('wnioski trenera zostają po odświeżeniu i są w wersji do druku', async () => {
  await openExpanded()
  fireEvent.change(notes(), { target: { value: 'Więcej\nstrzałów ' } })
  await waitFor(async () => expect((await loadMatch('a'))?.coachNotes).toBe('Więcej\nstrzałów '))
  cleanup()
  render(<App />)
  fireEvent.click(await screen.findByRole('button', { name: 'Wnioski trenera' }))

  expect(notes()).toHaveValue('Więcej\nstrzałów ')
  expect(document.querySelector('.printed-notes')).toHaveTextContent('Więcej strzałów')
})

test('przycisk drukuje, a tytuł strony jest nazwą pliku tylko w raporcie', async () => {
  const print = vi.spyOn(window, 'print').mockImplementation(() => {})
  await openExpanded()
  fireEvent.click(screen.getByRole('button', { name: /PDF/ }))
  expect(print).toHaveBeenCalledOnce()
  expect(document.title).toBe('Raport- Czerwoni – Niebiescy 1-0, 28.12.2026')

  location.hash = '#mecz=a'
  expect(await screen.findByRole('link', { name: /Raport z meczu/ })).toHaveAttribute('href', '#mecz=a/raport')
  expect(document.title).toBe('AmpAi')
})

test('raport nieistniejącego meczu daje komunikat', async () => {
  render(<App />)

  expect(await screen.findByRole('alert')).toHaveTextContent('Tego meczu nie ma')
})

const map = (team: string) => screen.queryByRole('img', { name: new RegExp(`^Mapa strzałów, ${team}`) })
const filter = (group: string, name: string) =>
  fireEvent.click(within(screen.getByRole('group', { name: group })).getByRole('button', { name }))
const rivalGoal: Shot = {
  ...goal,
  id: 'gol-rywala',
  seconds: 900,
  team: 'away',
  playerNumber: 9,
  assist: { kind: 'none' },
}

test('kierunek strzałów i linie na mapie pochodzą z zapisanego celu', async () => {
  await openExpanded({ events: [{ ...goal, aim: 0, aimHeight: 70, goalkeeperHand: 'right' }, secondHalfShot, loss] })

  expect(row('Kierunek strzałów', 'Z boku, krótki słupek')).toBe('Z boku, krótki słupek111')
  expect(row('Kierunek strzałów', 'W stronę ręki 1')).toBe('W stronę ręki111')
  expect(row('Kierunek strzałów', 'W stronę ręki, nisko')).toBe('W stronę ręki, nisko000')
  expect(row('Kierunek strzałów', 'W stronę ręki, wysoko')).toBe('W stronę ręki, wysoko111')
  expect(region('Kierunek strzałów').getByText(/celu: 1, bez wysokości: 1, bez celu lub ręki bramkarza: 1\./)).toBeInTheDocument()
  // The goal is at the left post: 2.5 m above the middle of the right line.
  const line = map('Czerwoni')!.querySelector('.pitch-shot-line')
  expect(['x1', 'y1', 'x2', 'y2'].map((name) => line?.getAttribute(name))).toEqual(['54', '8', '60', '17.5'])
})

test('linie stref są w jednej trzeciej boiska o wymiarach z meczu', async () => {
  await openExpanded({ pitch: { lengthMeters: 54, widthMeters: 36 } })
  const lines = [...map('Czerwoni')!.querySelectorAll('.pitch-zones line')]
  const at = (name: string) => lines.map((line) => Number(line.getAttribute(name)).toFixed(3))

  expect(at('x1')).toEqual(['18.000', '0.000', '36.000', '0.000'])
  expect(at('y1')).toEqual(['0.000', '12.000', '0.000', '24.000'])
})

test('filtry zmieniają mapę z legendą, a nie tabele, i da się je cofnąć', async () => {
  await openExpanded()
  filter('Wynik strzału', 'Gole')
  expect(map('Czerwoni')).toHaveAccessibleName('Mapa strzałów, Czerwoni: Gol: 1')
  expect(region('Mapa strzałów').getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Gol: 1'])
  expect(row('Porównanie drużyn', 'Strzały 1')).toBe('Strzały112000')

  filter('Strefa: szerokość boiska', 'Prawa strona')
  const status = region('Mapa strzałów').getByRole('status')
  expect(status).toHaveTextContent(
    'Widok mapy: wynik: Gole, szerokość boiska: Prawa strona. Pokazane: 0 z 2.',
  )
  // The description of the view must stay on paper.
  expect(status.closest('.no-print, .hint')).toBeNull()
  expect(screen.getAllByText('Brak strzałów w tym widoku.')).toHaveLength(2)

  fireEvent.click(screen.getByRole('button', { name: 'Pokaż wszystkie' }))
  expect(map('Czerwoni')).toHaveAccessibleName('Mapa strzałów, Czerwoni: Gol: 1, Obroniony: 1')
  expect(region('Mapa strzałów').queryByRole('status')).not.toBeInTheDocument()
})

test('kliknięcie strzału na mapie lub liście pokazuje tylko ten strzał i przewija film', async () => {
  await openExpanded()
  await waitFor(() => expect(FakePlayer.last.destroyed).toBe(false))
  FakePlayer.last.ready()
  fireEvent.click(map('Czerwoni')!.querySelector('.shot')!)
  expect(FakePlayer.last.seeks).toEqual([2100])
  expect(map('Czerwoni')).toHaveAccessibleName('Mapa strzałów, Czerwoni: Obroniony: 1')
  expect(region('Mapa strzałów').getByRole('status')).toHaveTextContent('jeden strzał, 2. połowa')

  fireEvent.click(region('Gole i wyróżnione zdarzenia').getByRole('button', { name: /· Gol ·/ }))
  expect(FakePlayer.last.seeks).toEqual([2100, 600])
  expect(map('Czerwoni')).toHaveAccessibleName('Mapa strzałów, Czerwoni: Gol: 1')

  // A filter starts again from all shots.
  filter('Wynik strzału', 'Celne')
  expect(map('Czerwoni')).toHaveAccessibleName('Mapa strzałów, Czerwoni: Gol: 1, Obroniony: 1')
})

test('„Ukryj dane rywala” usuwa go z raportu, gdy własna drużyna to goście', async () => {
  await openExpanded({
    ownTeam: 'away',
    score: { home: 2, away: 1 },
    events: [{ ...goal, assist: null }, secondHalfShot, loss, rivalGoal],
  })
  // The own team is first: Niebiescy have one goal in the first half.
  expect(row('Porównanie drużyn', 'Gole')).toBe('Gole101101')
  expect(screen.getAllByRole('note')).toHaveLength(2)
  const hide = screen.getByRole('checkbox', { name: 'Ukryj dane rywala (Czerwoni)' })
  expect(hide).not.toBeChecked()
  fireEvent.click(hide)

  expect(map('Czerwoni')).not.toBeInTheDocument()
  expect(map('Niebiescy')).toBeInTheDocument()
  expect(row('Porównanie drużyn', 'Gole')).toBe('Gole101')
  expect(row('Stałe fragmenty', 'Rożny')).toBe('Rożny000')
  expect(region('Gole i wyróżnione zdarzenia').getAllByRole('listitem')).toHaveLength(1)
  // The rival is only in the title, in the score warning and next to the checkbox.
  const visible = document.querySelector('.report')!.cloneNode(true) as Element
  visible.querySelectorAll('h2, .no-print').forEach((element) => element.remove())
  expect(visible).not.toHaveTextContent('Czerwoni')
  const [warning, ...others] = screen.getAllByRole('note')
  expect(warning).toHaveTextContent('Zapisane gole (1:1) nie zgadzają się z wynikiem meczu (2:1)')
  expect(others).toEqual([])

  fireEvent.click(hide)
  expect(map('Czerwoni')).toBeInTheDocument()
})

const toggle = (name: string) => screen.getByRole('button', { name })
const printed = (name: string) =>
  screen.getByRole('region', { name }).closest('.no-print') === null

test('po otwarciu rozwinięte jest tylko porównanie, a drukują się tylko rozwinięte sekcje', async () => {
  await open()
  const states = [...document.querySelectorAll('.section-toggle')].map((button) => [
    button.textContent,
    button.getAttribute('aria-expanded'),
  ])

  expect(states).toEqual([
    ['Porównanie drużyn', 'true'],
    ['Mapa strzałów', 'false'],
    ['Kierunek strzałów', 'false'],
    ['Stałe fragmenty', 'false'],
    ['Zawodnicy', 'false'],
    ['Skąd padały asysty', 'false'],
    ['Kluczowe akcje', 'false'],
    ['Gole i wyróżnione zdarzenia', 'false'],
    ['Wnioski trenera', 'false'],
  ])
  expect(region('Porównanie drużyn').getByRole('table')).toBeVisible()
  expect(region('Zawodnicy').queryByRole('table')).not.toBeInTheDocument()
  expect([printed('Porównanie drużyn'), printed('Zawodnicy')]).toEqual([true, false])

  fireEvent.click(toggle('Zawodnicy'))
  expect(toggle('Zawodnicy')).toHaveAttribute('aria-expanded', 'true')
  expect(region('Zawodnicy').getAllByRole('table')[0]).toBeVisible()
  expect(printed('Zawodnicy')).toBe(true)

  fireEvent.click(toggle('Zwiń wszystko'))
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  expect(printed('Porównanie drużyn')).toBe(false)
})

test('zwinięcie sekcji nie kasuje filtrów mapy ani wniosków', async () => {
  await openExpanded()
  filter('Wynik strzału', 'Gole')
  expect(printed('Wnioski trenera')).toBe(false)
  fireEvent.change(notes(), { target: { value: 'Szybciej' } })
  expect(printed('Wnioski trenera')).toBe(true)
  fireEvent.click(toggle('Zwiń wszystko'))
  expect(map('Czerwoni')).not.toBeInTheDocument()
  fireEvent.click(toggle('Rozwiń wszystko'))

  expect(map('Czerwoni')).toHaveAccessibleName('Mapa strzałów, Czerwoni: Gol: 1')
  expect(notes()).toHaveValue('Szybciej')
})

const attack: Attack = {
  id: 'akcja',
  startSeconds: 590,
  end: { kind: 'shot', shotId: 'gol' },
  team: 'home',
  startKind: 'recovery',
  startPosition: { x: 30, y: 40 },
  attackType: 'counter',
  steps: [{ kind: 'ground-pass', to: { x: 60, y: 30 }, playerNumber: 7 }],
  note: 'Szybki odbiór',
  source: 'human',
  approved: true,
}
const attacks: Attack[] = [
  {
    ...attack,
    id: 'rywal',
    startSeconds: 2200,
    team: 'away',
    end: { kind: 'no-shot', seconds: 2210, reason: 'loss' },
    steps: [],
    note: '',
  },
  attack,
  { ...attack, id: 'trwa', startSeconds: 800, end: null },
]
const attackCards = () => region('Kluczowe akcje').queryAllByRole('button', { name: /połowa, minuta/ })

test('kluczowe akcje są w kolejności meczu, z linkiem i przebiegiem, bez niedokończonych', async () => {
  await openExpanded({ attacks })
  expect(attackCards().map((card) => card.textContent)).toEqual([
    '1. połowa, minuta 6 · Czerwoni · Odbiór · Kontratak · Strzał: Gol',
    '2. połowa, minuta 23 · Niebiescy · Odbiór · Kontratak · Bez strzału (strata)',
  ])
  const section = region('Kluczowe akcje')
  expect(section.getByText('Szybki odbiór')).toBeInTheDocument()
  expect(section.getByText(/^Niedokończone akcje.*: 1\./)).toBeInTheDocument()
  expect(section.getByRole('link', { name: 'YouTube 9:50' })).toHaveAttribute(
    'href',
    'https://www.youtube.com/watch?v=abc_DEF-123&t=590s',
  )
  expect(section.getAllByRole('img', { name: /^Przebieg akcji/ })).toHaveLength(2)
  expect(document.querySelectorAll('.attack-cards .pitch-zones')).toHaveLength(2)
  // The attack without steps and a shot has nothing to list.
  const list = within(section.getByRole('list', { name: 'Kroki akcji' }))
  expect(list.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
    '1. Podanie po ziemi, nr 7',
    'Strzał: Gol, nr 7',
  ])

  await waitFor(() => expect(FakePlayer.last.destroyed).toBe(false))
  FakePlayer.last.ready()
  fireEvent.click(attackCards()[0]!)
  expect(FakePlayer.last.seeks).toEqual([590])
})

test('wybór efektu i ukrycie rywala działają też w druku', async () => {
  await openExpanded({ attacks })
  filter('Efekt akcji', 'Bez strzału')
  expect(attackCards()).toHaveLength(1)
  const status = region('Kluczowe akcje').getByRole('status')
  expect(status).toHaveTextContent('Efekt akcji: Bez strzału. Pokazane: 1 z 2.')
  expect(status.closest('.no-print, .hint')).toBeNull()
  filter('Efekt akcji', 'Wszystkie')

  fireEvent.click(screen.getByRole('checkbox', { name: /^Ukryj dane rywala/ }))
  expect(attackCards()).toHaveLength(1)
  expect(screen.getByRole('region', { name: 'Kluczowe akcje' })).not.toHaveTextContent('Niebiescy')
})

test('rozwinięte kluczowe akcje drukują się z rysunkami, legendą i krokami, a zwinięte wcale', async () => {
  await openExpanded({ attacks })
  const section = region('Kluczowe akcje')
  for (const element of [
    ...section.getAllByRole('img', { name: /^Przebieg/ }),
    section.getByRole('list', { name: 'Legenda rysunku akcji' }),
    section.getByRole('list', { name: 'Kroki akcji' }),
  ]) {
    expect(element.closest('.no-print')).toBeNull()
  }
  expect(screen.queryByRole('checkbox', { name: /Drukuj/ })).not.toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'Kluczowe akcje' }))
  expect(printed('Kluczowe akcje')).toBe(false)
})

test('wskazanie kroku albo strzału wyróżnia go na rysunku i na liście', async () => {
  await openExpanded({ attacks })
  const section = region('Kluczowe akcje')
  const [step, shot] = within(section.getByRole('list', { name: 'Kroki akcji' })).getAllByRole('listitem')
  const drawing = section.getAllByRole('img', { name: /^Przebieg/ })[0]!
  const drawnStep = drawing.querySelector('[data-kind]')!
  const drawnShot = drawing.querySelector('.attack-shot')!
  const chosen = () => [step!, shot!, drawnStep, drawnShot].map((element) => /-chosen/.test(element.getAttribute('class') ?? ''))

  fireEvent.mouseEnter(drawnStep)
  expect(chosen()).toEqual([true, false, true, false])
  fireEvent.mouseLeave(drawnStep)
  expect(chosen()).toEqual([false, false, false, false])
  fireEvent.mouseEnter(shot!)
  expect(chosen()).toEqual([false, true, false, true])
  fireEvent.mouseLeave(shot!)
  // A finger only taps.
  fireEvent.click(drawnShot)
  expect(chosen()).toEqual([false, true, false, true])
  fireEvent.click(step!)
  expect(chosen()).toEqual([true, false, true, false])
})

test('kluczowe akcje nie zmieniają tabel raportu', async () => {
  const tables = () => screen.getAllByRole('table').map((table) => table.textContent)
  await openExpanded()
  const before = tables()
  expect(region('Kluczowe akcje').getByText(/^Nie ma dokończonych akcji/)).toBeInTheDocument()
  cleanup()
  await openExpanded({ attacks })
  expect(tables()).toEqual(before)
})

test('mapa strzałów pokazuje prowadzenie między asystą a golem', async () => {
  await openExpanded({
    attacks: [
      {
        id: 'akcja',
        startSeconds: 590,
        end: { kind: 'shot', shotId: 'gol' },
        team: 'home',
        startKind: 'recovery',
        startPosition: { x: 60, y: 70 },
        attackType: null,
        steps: [
          { kind: 'ground-pass', to: { x: 70, y: 50 }, playerNumber: 10 },
          { kind: 'dribble', to: { x: 89, y: 21 }, playerNumber: 7 },
        ],
        note: '',
        source: 'human',
        approved: true,
      },
    ],
  })
  const map = screen.getByRole('img', { name: /^Mapa strzałów, Czerwoni/ })
  expect(map.querySelectorAll('.pitch-arrow')).toHaveLength(1)
  expect(map.querySelectorAll('[data-kind="dribble"]')).toHaveLength(1)
  expect(region('Mapa strzałów').getByText('Prowadzenie piłki')).toBeInTheDocument()
})
