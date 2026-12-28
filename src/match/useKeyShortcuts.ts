import { useEffect, useEffectEvent } from 'react'
import { isShortcutAllowed } from '../player/usePlayerShortcuts'

/** Calls the function saved under the pressed key. Keys are written in lower case, e.g. "p". */
export function useKeyShortcuts(actions: Record<string, () => void>, enabled: boolean) {
  // Always sees the newest functions, without adding the listener again after every change.
  const press = useEffectEvent((event: KeyboardEvent) => {
    // With Caps Lock on, the browser reports "P".
    const key = event.key.toLowerCase()
    const action = Object.hasOwn(actions, key) ? actions[key] : undefined
    if (!action || !isShortcutAllowed(event)) return
    // On the full screen the coach would not see the form that the key opens.
    if (document.fullscreenElement) return
    event.preventDefault()
    if (!event.repeat) action()
  })

  useEffect(() => {
    if (!enabled) return
    const handleKeyDown = (event: KeyboardEvent) => press(event)
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [enabled])
}
