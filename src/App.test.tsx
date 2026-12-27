import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { App } from './App'

test('pokazuje nazwę i opis aplikacji', () => {
  render(<App />)

  expect(screen.getByRole('heading', { level: 1, name: 'AmpAi' })).toBeInTheDocument()
  expect(screen.getByText(/analiza meczów ampfutbolu/i)).toBeInTheDocument()
})
