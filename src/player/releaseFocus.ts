import type { MouseEvent } from 'react'

/** After a mouse click Space should pause the video, not press the same button again. */
export function releaseFocusAfterMouseClick(event: MouseEvent) {
  // A click in a text field must leave the focus there, or typing would be impossible.
  const isButton = event.target instanceof Element && event.target.closest('button') !== null
  // detail is 0 when the button was pressed from the keyboard
  if (isButton && event.detail > 0) releaseFocus()
}

export function releaseFocus() {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
}
