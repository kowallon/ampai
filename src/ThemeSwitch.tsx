import { useState } from 'react'
import { releaseFocusAfterMouseClick } from './player/releaseFocus'
import { loadTheme, setTheme, type Theme } from './theme'

const THEMES: [theme: Theme, label: string][] = [
  ['system', 'Systemowy'],
  ['light', 'Jasny'],
  ['dark', 'Ciemny'],
]

export function ThemeSwitch() {
  const [chosen, setChosen] = useState(loadTheme)

  return (
    <div className="theme-switch" onClick={releaseFocusAfterMouseClick}>
      <span aria-hidden="true">Motyw</span>
      <div className="toggles" role="group" aria-label="Motyw">
        {THEMES.map(([theme, label]) => (
          <button
            key={theme}
            type="button"
            aria-pressed={chosen === theme}
            onClick={() => {
              setTheme(theme)
              setChosen(theme)
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}
