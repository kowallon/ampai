import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { AttackLegend, AttackPath } from './AttackDrawing'
import type { AttackStep } from './match'

const size = { lengthMeters: 60, widthMeters: 40 }
const start = { x: 50, y: 50 }
const step = (kind: 'ground-pass' | 'high-pass' | 'dribble', x: number, y: number): AttackStep => ({
  kind,
  to: { x, y },
  playerNumber: null,
})

function draw(steps: AttackStep[], position = { x: 90, y: 50 }) {
  const shot = { position, aim: null, result: 'goal' } as const
  const { container } = render(
    <svg>
      <AttackPath size={size} startPosition={start} steps={steps} shot={shot} />
    </svg>,
  )
  return container
}

test('każdy rodzaj kroku ma inny kształt, a numery mają tylko kroki z piłką', () => {
  const container = draw([
    step('ground-pass', 60, 50),
    { kind: 'run', from: { x: 10, y: 10 }, to: { x: 30, y: 10 }, playerNumber: null },
    step('high-pass', 80, 50),
    { kind: 'recovery', at: { x: 40, y: 50 }, playerNumber: null },
    step('dribble', 60, 50),
  ])
  const shape = (kind: string) => container.querySelector(`[data-kind=${kind}] path`)!

  expect(shape('ground-pass').getAttribute('d')).toMatch(/^M 0 0 H/)
  expect(shape('high-pass').getAttribute('d')).toContain('Q')
  expect(shape('dribble').getAttribute('d')).toContain('t')
  expect(shape('run')).toHaveClass('attack-run')
  expect(shape('recovery')).toHaveClass('attack-recovery')
  expect([...container.querySelectorAll('text')].map((text) => text.textContent)).toEqual(['1', '2', '3', '4'])
})

test.each(['ground-pass', 'high-pass', 'dribble'] as const)(
  'bardzo krótki krok zostaje widoczny i nie psuje rysunku: %s',
  (kind) => {
    const container = draw([step(kind, 50, 50), step(kind, 50.5, 50), step(kind, 53, 50), step(kind, 55, 51)])
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/)
    expect(container.querySelectorAll('[data-kind] > *')).toHaveLength(4)
    expect(container.querySelectorAll('text')).toHaveLength(4)
  },
)

test('akcja bez kroków pokazuje początek i strzał', () => {
  const container = draw([])
  expect(container.querySelector('.attack-start')).toHaveAttribute('cx', '30')
  expect(container.querySelector('.shot-goal')).toBeInTheDocument()
  expect(container.querySelector('[data-kind]')).not.toBeInTheDocument()
})

test('strzałka kończy się przed znacznikiem strzału, gdy prowadzi do tego samego miejsca', () => {
  const head = (container: Element) => container.querySelector('.attack-head')!.getAttribute('transform')
  // 24 m, with and without the radius of the marker.
  expect(head(draw([step('ground-pass', 90, 50)]))).toMatch(/^translate\(22\.9/)
  expect(head(draw([step('ground-pass', 90, 50)], { x: 95, y: 20 }))).toMatch(/^translate\(24 /)
})

test('łuk podania górą przy linii bocznej wygina się do środka boiska', () => {
  for (const [y, sign] of [[0, 1], [100, -1]] as const) {
    const { container, unmount } = render(
      <svg>
        <AttackPath size={size} startPosition={{ x: 20, y }} steps={[step('high-pass', 80, y)]} shot={null} />
      </svg>,
    )
    const [, , bend] = container.querySelector('.attack-line')!.getAttribute('d')!.match(/Q (\S+) (\S+)/)!
    expect(Math.sign(Number(bend))).toBe(sign)
    unmount()
  }
})

test('legenda wyjaśnia tylko użyte znaki', () => {
  render(<AttackLegend steps={[step('dribble', 1, 1), step('dribble', 2, 2)]} shotResults={['saved']} />)
  expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
    'Początek',
    'Prowadzenie piłki',
    'Strzał: Obroniony',
  ])
})
