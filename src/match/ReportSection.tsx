import type { MouseEventHandler, ReactNode } from 'react'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'

export type SectionState = {
  /** Also the beginning of the id of the heading. */
  id: string
  isOpen: boolean
  onToggle: () => void
}

type ReportSectionProps = {
  section: SectionState
  title: string
  className?: string
  /** For a section with nothing to print. A closed section is never printed. */
  isPrinted?: boolean
  onClick?: MouseEventHandler
  children: ReactNode
}

/** A section of the report that opens and closes with its heading. */
export function ReportSection({
  section: { id, isOpen, onToggle },
  title,
  className = '',
  isPrinted = true,
  onClick,
  children,
}: ReportSectionProps) {
  const headingId = `${id}-heading`
  const contentId = `${id}-content`
  return (
    <section
      className={`card ${className} ${isOpen && isPrinted ? '' : 'no-print'}`}
      aria-labelledby={headingId}
      onClick={onClick}
    >
      <h3 id={headingId}>
        <button
          type="button"
          className="section-toggle"
          aria-expanded={isOpen}
          aria-controls={contentId}
          onClick={(event) => {
            onToggle()
            releaseFocusAfterMouseClick(event)
          }}
        >
          {title}
        </button>
      </h3>
      {/* Hidden, not removed, so the filters of the maps survive closing. */}
      <div id={contentId} hidden={!isOpen}>
        {children}
      </div>
    </section>
  )
}
