/** Also read by the script in index.html, which sets the theme before the page is drawn. */
export const THEME_KEY = 'ampai-theme'

/** "System" follows the browser or the operating system. */
export type Theme = 'system' | 'light' | 'dark'

/** A setting of this browser, not of a match, so it is kept outside the saved matches. */
export function loadTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    return saved === 'light' || saved === 'dark' ? saved : 'system'
  } catch {
    return 'system'
  }
}

/** The theme changes even when the browser refuses to remember it. */
export function setTheme(theme: Theme): void {
  const root = document.documentElement
  if (theme === 'system') delete root.dataset.theme
  else root.dataset.theme = theme

  try {
    if (theme === 'system') localStorage.removeItem(THEME_KEY)
    else localStorage.setItem(THEME_KEY, theme)
  } catch {
    // Blocked storage: the choice lasts until the page is closed.
  }
}
