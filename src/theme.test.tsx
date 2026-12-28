import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import page from '../index.html?raw'
import { THEME_KEY } from './theme'
import { ThemeSwitch } from './ThemeSwitch'

const root = document.documentElement

function reset() {
  vi.restoreAllMocks()
  localStorage.clear()
  delete root.dataset.theme
}
beforeEach(reset)
afterEach(reset)

const choose = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const chosen = () => screen.getByRole('button', { pressed: true }).textContent

/** Runs the script from index.html, as the browser does before drawing the page. */
function startPage() {
  delete root.dataset.theme
  const script = /<script>([\s\S]*?)<\/script>/.exec(page)
  new Function(script![1]!)()
}

function blockStorage() {
  const refuse = () => {
    throw new DOMException('Zablokowane', 'SecurityError')
  }
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse)
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse)
  vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(refuse)
}

test('domyślny motyw jest systemowy', () => {
  startPage()
  render(<ThemeSwitch />)

  expect(chosen()).toBe('Systemowy')
  expect(root).not.toHaveAttribute('data-theme')
})

test.each([
  ['Ciemny', 'dark'],
  ['Jasny', 'light'],
])('motyw %s działa od razu i zostaje po odświeżeniu', (name, theme) => {
  render(<ThemeSwitch />)
  choose(name)
  expect(root).toHaveAttribute('data-theme', theme)

  cleanup()
  startPage()
  expect(root).toHaveAttribute('data-theme', theme)
  render(<ThemeSwitch />)
  expect(chosen()).toBe(name)
})

test('powrót do motywu systemowego kasuje zapisany wybór', () => {
  render(<ThemeSwitch />)
  choose('Ciemny')
  choose('Systemowy')

  expect(localStorage.getItem(THEME_KEY)).toBeNull()
  startPage()
  expect(root).not.toHaveAttribute('data-theme')
})

test('nieznany zapisany motyw oznacza systemowy', () => {
  localStorage.setItem(THEME_KEY, 'różowy')
  startPage()
  render(<ThemeSwitch />)

  expect(root).not.toHaveAttribute('data-theme')
  expect(chosen()).toBe('Systemowy')
})

test('zablokowana pamięć nie psuje startu ani zmiany motywu', () => {
  blockStorage()
  startPage()
  render(<ThemeSwitch />)
  choose('Ciemny')

  expect(root).toHaveAttribute('data-theme', 'dark')
  expect(chosen()).toBe('Ciemny')
})
