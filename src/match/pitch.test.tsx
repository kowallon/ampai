import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { FakePlayer, installFakeYouTube, removeFakeYouTube } from '../player/fakeYouTube'
import { createMatch } from './match'
import { saveMatch } from './matchStore'
import { Pitch } from './Pitch'

beforeEach(() => {
  history.replaceState(null, '', '/#mecz=a')
  installFakeYouTube()
})

afterEach(() => {
  vi.restoreAllMocks()
  removeFakeYouTube()
})

function matchWithTeams() {
  const match = createMatch('a', '2026-12-28')
  match.teams.home.name = 'Czerwoni'
  match.teams.away.name = 'Niebiescy'
  return match
}

test('rysunek ma proporcje boiska z danego meczu', () => {
  const match = { ...matchWithTeams(), pitch: { lengthMeters: 55, widthMeters: 38.5 } }
  render(<Pitch match={match} half={1} position={null} onPick={() => {}} />)

  // The pitch and 3 m of space on each side.
  expect(screen.getByRole('img')).toHaveAttribute('viewBox', '-3 -3 61 44.5')
})

test('kliknięcie podaje miejsce względem murawy, a nie całego rysunku', () => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return this.classList.contains('pitch-grass')
      ? new DOMRect(130, 80, 600, 400)
      : new DOMRect(100, 50, 660, 460)
  })
  const onPick = vi.fn()
  render(<Pitch match={matchWithTeams()} half={1} position={null} onPick={onPick} />)

  fireEvent.click(screen.getByRole('img'), { clientX: 580, clientY: 180 })

  expect(onPick).toHaveBeenCalledExactlyOnceWith({ x: 75, y: 25 })
})

test('znacznik stoi w zaznaczonym miejscu', () => {
  const { container } = render(
    <Pitch match={matchWithTeams()} half={1} position={{ x: 75, y: 25 }} onPick={() => {}} />,
  )

  const marker = container.querySelector('.pitch-marker')
  expect(marker).toHaveAttribute('cx', '45')
  expect(marker).toHaveAttribute('cy', '10')
})

test('kierunki ataku zmieniają się razem z połową oglądaną na nagraniu', async () => {
  const match = matchWithTeams()
  match.video = { videoId: 'abc_DEF-123', startSeconds: 0 }
  Object.assign(match.halves[0], { startSeconds: 275, endSeconds: 1490 })
  Object.assign(match.halves[1], { startSeconds: 2063, endSeconds: 3280 })
  await saveMatch(match)
  render(<App />, { wrapper: StrictMode })

  await screen.findByRole('img', { name: '1. połowa: Czerwoni w prawo, Niebiescy w lewo' })
  await waitFor(() => expect(FakePlayer.last.destroyed).toBe(false))
  FakePlayer.last.ready()
  FakePlayer.last.currentTime = 2100

  await screen.findByRole('img', { name: '2. połowa: Niebiescy w prawo, Czerwoni w lewo' })
})

test.each([
  { lengthMeters: 55, widthMeters: 35 },
  { lengthMeters: 60, widthMeters: 40 },
  { lengthMeters: 65, widthMeters: 45 },
])('pole ma 8 × 10 m na środku linii bramkowej, boisko $lengthMeters × $widthMeters m', (pitch) => {
  const { container } = render(
    <Pitch match={{ ...matchWithTeams(), pitch }} half={1} position={null} onPick={() => {}} />,
  )

  const areas = container.querySelectorAll('.pitch-lines rect[width="8"][height="10"]')
  expect(areas).toHaveLength(2)
  for (const area of areas) {
    expect(area).toHaveAttribute('y', String(pitch.widthMeters / 2 - 5))
  }
})

test('strzałka biegnie od podania i kończy się przy znaczniku strzału', () => {
  const { container, rerender } = render(
    <Pitch match={matchWithTeams()} half={1} position={{ x: 50, y: 75 }} assist={{ x: 50, y: 25 }} onPick={null} />,
  )
  // 20 m straight down the screen, minus the radius of the marker.
  const arrow = container.querySelector('.pitch-arrow')
  expect(arrow).toHaveAttribute('transform', 'translate(30 10) rotate(90)')
  expect(arrow?.querySelector('path')?.getAttribute('d')).toMatch(/^M 19 0 /)

  rerender(
    <Pitch match={matchWithTeams()} half={1} position={{ x: 50, y: 25 }} assist={{ x: 50, y: 25 }} onPick={null} />,
  )
  expect(container.querySelector('.pitch-arrow')).not.toBeInTheDocument()
  expect(container.querySelector('.pitch-assist')).toBeInTheDocument()
})

test('po prowadzeniu piłki strzałka podania kończy się tam, gdzie podanie dotarło', () => {
  const { container } = render(
    <Pitch
      match={matchWithTeams()}
      half={1}
      position={{ x: 50, y: 75 }}
      assist={{ x: 10, y: 25 }}
      carry={[{ x: 50, y: 25 }]}
      onPick={null}
    />,
  )
  // 24 m to the right, and then 20 m down to the mark of the shot.
  const arrow = container.querySelector('.pitch-arrow')
  expect(arrow).toHaveAttribute('transform', 'translate(6 10) rotate(0)')
  expect(arrow?.querySelector('path')?.getAttribute('d')).toMatch(/^M 24 0 /)
  const dribbles = container.querySelectorAll('[data-kind="dribble"] > g')
  expect(dribbles).toHaveLength(1)
  expect(dribbles[0]).toHaveAttribute('transform', 'translate(30 10) rotate(90)')
  expect(dribbles[0]?.querySelector('.attack-head')?.getAttribute('transform')).toMatch(/^translate\(19 /)
})
