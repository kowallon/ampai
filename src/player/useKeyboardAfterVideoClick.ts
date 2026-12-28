import { useEffect, type RefObject } from 'react'

/** Moving the focus into the video took about 5 ms in Chrome; a slow computer needs more. */
const TAB_EFFECT_MS = 500

/**
 * A click in the video gives the keyboard to YouTube, and then the app's shortcuts stop working.
 * This takes the keyboard back, but leaves it there for a person who entered the video with Tab.
 */
export function useKeyboardAfterVideoClick(containerRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let lastTabAt = Number.NEGATIVE_INFINITY
    let timer: ReturnType<typeof setTimeout> | undefined

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Tab') lastTabAt = performance.now()
    }

    // The page cannot see clicks inside the video, only that it has just lost the keyboard.
    const handleBlur = () => {
      clearTimeout(timer)
      // Waiting for the release of Tab would not work: it can come before this event or never.
      const enteredWithTab = performance.now() - lastTabAt < TAB_EFFECT_MS
      lastTabAt = Number.NEGATIVE_INFINITY
      if (enteredWithTab) return
      // Some browsers point to the newly focused element only after this event.
      timer = setTimeout(() => {
        const focused = document.activeElement
        if (focused instanceof HTMLIFrameElement && container.contains(focused)) {
          takeKeyboard(container)
        }
      })
    }

    window.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('blur', handleBlur)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('blur', handleBlur)
    }
  }, [containerRef])
}

/** Focus goes through the element around the video, so the next Tab still starts from here. */
function takeKeyboard(container: HTMLElement) {
  container.tabIndex = -1
  container.focus({ preventScroll: true })
  container.blur()
  container.removeAttribute('tabindex')
}
