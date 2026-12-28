import { act, fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useKeyboardAfterVideoClick } from './useKeyboardAfterVideoClick'

function Page() {
  const ref = useRef<HTMLDivElement>(null)
  useKeyboardAfterVideoClick(ref)
  return (
    <>
      <button type="button">Obok</button>
      <div ref={ref}>
        <iframe title="Film" />
      </div>
      <iframe title="Inna ramka" />
    </>
  )
}

beforeEach(() => {
  vi.useFakeTimers()
  render(<Page />)
})

afterEach(() => {
  vi.useRealTimers()
})

const video = () => screen.getByTitle('Film')

/** What the page sees when the keyboard goes to a frame, by a click or by Tab. */
function moveFocusTo(frame: HTMLElement) {
  frame.focus()
  expect(frame).toHaveFocus()
  fireEvent.blur(window)
  act(() => vi.runAllTimers())
}

test('każde kliknięcie w film oddaje klawiaturę aplikacji', () => {
  moveFocusTo(video())
  expect(document.body).toHaveFocus()
  moveFocusTo(video())
  expect(document.body).toHaveFocus()
})

test('wejście klawiszem Tab zostawia klawiaturę w filmie', () => {
  fireEvent.keyDown(document.body, { key: 'Tab' })
  moveFocusTo(video())
  expect(video()).toHaveFocus()

  // One Tab counts once, so a click right after leaving the video works.
  screen.getByRole('button').focus()
  moveFocusTo(video())
  expect(document.body).toHaveFocus()
})

test('szybko puszczony Tab też wchodzi do filmu', () => {
  fireEvent.keyDown(document.body, { key: 'Tab' })
  // The browser needs a moment to move the focus, and the key can be released before that.
  fireEvent.keyUp(document.body, { key: 'Tab' })
  vi.advanceTimersByTime(100)
  moveFocusTo(video())
  expect(video()).toHaveFocus()
})

test('Tab użyty wcześniej poza filmem nie przeszkadza w kliknięciu', () => {
  fireEvent.keyDown(document.body, { key: 'Tab' })
  vi.advanceTimersByTime(1000)
  moveFocusTo(video())
  expect(document.body).toHaveFocus()
})

test('inna ramka zatrzymuje klawiaturę', () => {
  moveFocusTo(screen.getByTitle('Inna ramka'))
  expect(screen.getByTitle('Inna ramka')).toHaveFocus()
})
