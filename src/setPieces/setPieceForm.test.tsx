import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { installFakeYouTube, removeFakeYouTube } from '../player/fakeYouTube'
import type { Rival } from './rival'
import { loadRival, saveRival } from './rivalStore'
import { sampleRival } from './sampleRival'

beforeEach(() => {
  installFakeYouTube()
  // The half is drawn with 10 pixels for a meter, and the goal as 100 × 100 pixels.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return this.classList.contains('goal-area')
      ? new DOMRect(0, 0, 220, 145)
      : new DOMRect(0, 0, 400, 300)
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  removeFakeYouTube()
})

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const click = (name: string | RegExp) => fireEvent.click(button(name))
const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const map = () => screen.getByRole('img', { name: /^Połowa boiska/ })
const clickMap = (clientX: number, clientY: number) => fireEvent.click(map(), { clientX, clientY })
const form = () => within(screen.getByRole('region', { name: 'Zapis stałego fragmentu' }))
const transforms = (selector: string) =>
  [...map().querySelectorAll(selector)].map((element) => element.getAttribute('transform'))

async function openRival(rival: Rival = { ...sampleRival(), setPieces: [] }) {
  await saveRival(rival)
  history.replaceState(null, '', `/#rywal=${rival.id}`)
  render(<App />, { wrapper: StrictMode })
  await screen.findByRole('heading', { name: `${rival.name}: stałe fragmenty` })
  await act(async () => {})
}

async function getSaved(id = 'rywal-1') {
  await screen.findByText('Zapisano')
  return (await loadRival(id))!.setPieces
}

test('cały rożny z rysunkiem i golem zapisuje się tak, jak go zaznaczono', async () => {
  await openRival()
  click(/Dodaj stały fragment/)
  click('Rożny')
  clickMap(0, 0)
  clickMap(160, 60)
  type(/^Numer \(/, '7')
  click('Broniący')
  clickMap(200, 40)
  click('Bramkarz')
  clickMap(200, 5)
  click('Podanie górą')
  clickMap(160, 60)
  click('Ruch bez piłki')
  clickMap(160, 60)
  expect(screen.getByText('Atakujący nr 7: kliknij, dokąd pobiegł bez piłki.')).toBeInTheDocument()
  clickMap(180, 45)
  click('Strzał')
  clickMap(180, 45)
  click('Gol')
  type(/Numer strzelca/, '7')
  fireEvent.click(screen.getByRole('img', { name: /Bramka oczami strzelca/ }), {
    clientX: 110,
    clientY: 80,
  })
  click('Dochodząca')
  click('Krótki')
  type(/^Notatka/, ' Zawsze tak samo ')
  click('Zapisz')

  expect(form().getByRole('status')).toHaveTextContent('Dodano stały fragment: bez czasu, Rożny, strzał: gol.')
  const [saved] = await getSaved()
  const attackerId = saved!.attackers[0]!.id
  expect(saved).toMatchObject({
    matchId: 'nowy',
    kind: 'corner',
    ball: { x: 100, y: 0 },
    attackers: [{ position: { x: 90, y: 40 }, number: 7 }],
    defenders: [{ position: { y: 50 } }],
    passes: [{ kind: 'high-pass', to: { x: 90, y: 40 } }],
    runs: [{ attackerId, to: { x: 92.5, y: 45 } }],
    ending: { kind: 'shot', shot: { result: 'goal', playerNumber: 7, aim: 50 } },
    swing: 'in',
    post: 'near',
    note: 'Zawsze tak samo',
    source: 'human',
    approved: true,
  })
  expect(JSON.stringify(saved)).not.toMatch(/hand/i)
})

test('formularz nie pyta o rękę bramkarza', async () => {
  await openRival()
  click(/Dodaj stały fragment/)
  click('Strzał')
  click('Obroniony')
  expect(screen.getByRole('img', { name: /Bramka oczami strzelca/ })).toBeInTheDocument()
  expect(screen.queryByText(/ręk/i)).not.toBeInTheDocument()
  click('Zablokowany')
  expect(screen.queryByRole('img', { name: /Bramka oczami strzelca/ })).not.toBeInTheDocument()
  click('Samobój broniących')
  expect(screen.queryByLabelText(/Numer strzelca/)).not.toBeInTheDocument()
})

test('brak rodzaju daje komunikat dopiero po próbie zapisu', async () => {
  await openRival()
  click(/Dodaj stały fragment/)
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  click('Zapisz')
  expect(screen.getByRole('alert')).toHaveTextContent('Wybierz rodzaj stałego fragmentu.')
  click('Aut')
  expect(screen.getByRole('alert')).toHaveTextContent('Kliknij na mapie miejsce piłki.')
})

test('fragment zapisany wcześniej tylko z czasem można uzupełnić', async () => {
  await openRival(sampleRival())
  expect(screen.getAllByText('Do uzupełnienia: rodzaj, miejsce piłki')).toHaveLength(2)
  click('Popraw: 5:00, Niebiescy, 01.11.2026')
  click('Wolny')
  clickMap(400, 100)
  click('Zapisz')

  const [first, second, third] = sampleRival().setPieces
  const saved = await getSaved()
  expect(saved.slice(0, 2)).toEqual([first, second])
  expect(saved[2]).toMatchObject({ ...third, kind: 'free-kick', ball: { y: 100 } })
  expect(button('5:00, Wolny, Niebiescy, 01.11.2026')).toBeInTheDocument()
})

test('przesunięcie piłki i zawodnika przesuwa początki strzałek', async () => {
  const rival = sampleRival()
  // Long enough to be an arrow: a very short run is only a dot.
  rival.setPieces[0]!.runs[0]!.to = { x: 70, y: 70 }
  await openRival(rival)
  click(/^Popraw: 15:00/)
  const starts = (kind: string) =>
    transforms(`[data-kind="${kind}"] > g`).map((text) =>
      /translate\(([^)]*)\)/
        .exec(text!)![1]!
        .split(' ')
        .map((value) => Number(Number(value).toFixed(3)))
        .join(' '),
    )
  expect(starts('ground-pass')).toEqual(['0 0'])
  expect(starts('high-pass')).toEqual(['4 4.8'])
  expect(starts('run')).toEqual(['16 6', '24 9'])

  click('Piłka')
  clickMap(400, 0)
  click('Atakujący')
  clickMap(160, 60)
  click('Przesuń')
  clickMap(100, 200)
  expect(starts('ground-pass')).toEqual(['40 0'])
  expect(starts('high-pass')).toEqual(['4 4.8'])
  expect(starts('run')).toEqual(['10 20', '24 9'])
})

test('kliknięty fragment pokazuje swoją mapę, a otwarty rysunek blokuje listę', async () => {
  await openRival(sampleRival())
  expect(screen.queryByRole('img', { name: /^Połowa boiska/ })).not.toBeInTheDocument()
  click('15:00, Rożny, strzał: gol, Niebiescy, 01.11.2026')
  expect(map()).toHaveAccessibleName(
    'Połowa boiska z bramką na górze: piłka, atakujący: 2, broniący: 1, bramkarz, podania: 2, ruch bez piłki: 2, strzał',
  )
  // A saved map is only for looking.
  clickMap(100, 100)
  expect(map().querySelectorAll('.set-piece-attacker')).toHaveLength(2)

  click(/^Popraw: 15:00/)
  clickMap(50, 200)
  expect(button('5:00, Niebiescy, 01.11.2026')).toBeDisabled()
  expect(map().querySelectorAll('.set-piece-attacker')).toHaveLength(3)
  click('Anuluj (Esc)')
  expect(map().querySelectorAll('.set-piece-attacker')).toHaveLength(2)
  expect(await loadRival('rywal-1')).toEqual(sampleRival())
})

test('zawodnicy mają różne kształty, a numer jest w kole', async () => {
  await openRival(sampleRival())
  click(/^15:00/)
  expect(map().querySelector('.set-piece-attacker circle')).toBeInTheDocument()
  expect(map().querySelector('.set-piece-defender rect')).toBeInTheDocument()
  expect(map().querySelector('.set-piece-goalkeeper path')).toBeInTheDocument()
  expect([...map().querySelectorAll('text')].map((text) => text.textContent)).toEqual(['7'])
})

test('inne wymiary boiska nie zmieniają zapisanych miejsc', async () => {
  await openRival(sampleRival())
  click(/^15:00/)
  expect(transforms('.set-piece-attacker')[0]).toBe('translate(16 6)')
  type(/Szerokość boiska/, '50')
  expect(transforms('.set-piece-attacker')[0]).toBe('translate(20 6)')
  await waitFor(async () =>
    expect((await loadRival('rywal-1'))?.matches[1]?.pitch.widthMeters).toBe(50),
  )
  expect((await loadRival('rywal-1'))?.setPieces).toEqual(sampleRival().setPieces)
})
