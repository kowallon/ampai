import { useEffect } from 'react'
import type { PlayerCommands } from './useYouTubePlayer'

export const SEEK_STEP_SECONDS = 5

export function usePlayerShortcuts(commands: PlayerCommands, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey)
        return
      if (isInside(event, 'input, textarea, select, [contenteditable]')) return

      if (event.key === ' ') {
        // A button reached with Tab keeps its standard Space behaviour.
        if (isInside(event, 'button, a')) return
        if (!event.repeat) commands.togglePlay()
      } else if (event.key === 'ArrowLeft') {
        commands.seekBy(-SEEK_STEP_SECONDS)
      } else if (event.key === 'ArrowRight') {
        commands.seekBy(SEEK_STEP_SECONDS)
      } else {
        return
      }
      event.preventDefault()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [commands, enabled])
}

function isInside(event: KeyboardEvent, selector: string): boolean {
  return event.target instanceof Element && event.target.closest(selector) !== null
}
