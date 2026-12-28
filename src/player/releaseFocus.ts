import type { MouseEvent } from 'react'

/** After a mouse click Space should pause the video, not press the same button again. */
export function releaseFocusAfterMouseClick(event: MouseEvent) {
  // detail is 0 when the button was pressed from the keyboard
  if (event.detail > 0) releaseFocus()
}

export function releaseFocus() {
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
}
