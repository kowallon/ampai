import { useState } from 'react'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import type { Match, MatchEvent } from './match'
import { isGoal, sortEvents } from './matchEvents'
import { describeEvent, describeMatchTime } from './matchLabels'

type EventListProps = {
  match: Match
  /** The event whose place is shown on the pitch. */
  shownId: string | null
  /** True while an event is being added or corrected. */
  disabled: boolean
  onShow: (event: MatchEvent) => void
  onEdit: (event: MatchEvent) => void
  /** Adds the event to the report or takes it out. */
  onHighlight: (id: string) => void
  onDelete: (id: string) => void
}

/** Saved events in the order of the recording. */
export function EventList({
  match,
  shownId,
  disabled,
  onShow,
  onEdit,
  onHighlight,
  onDelete,
}: EventListProps) {
  const [idToConfirm, setIdToConfirm] = useState<string | null>(null)

  return (
    <section
      className="card"
      aria-labelledby="events-heading"
      onClick={releaseFocusAfterMouseClick}
    >
      <h3 id="events-heading">Zapisane akcje ({match.events.length})</h3>
      <p className="hint">
        {match.events.length === 0
          ? 'Nie ma jeszcze żadnej akcji.'
          : disabled
            ? 'Najpierw zapisz albo anuluj otwartą akcję.'
            : 'Kliknij akcję, aby przewinąć film i zobaczyć jej miejsce na boisku. Gwiazdka dodaje ją do najważniejszych akcji w raporcie; gole są tam zawsze.'}
      </p>
      <ul className="event-list">
        {sortEvents(match.events).map((event) => {
          const description = describeEvent(match, event)
          const inReport = isGoal(event) || event.highlighted
          return (
            <li key={event.id}>
              <button
                type="button"
                className="event-star"
                disabled={disabled || isGoal(event)}
                aria-pressed={inReport}
                aria-label={`W raporcie: ${description}`}
                onClick={() => onHighlight(event.id)}
              >
                {inReport ? '★' : '☆'}
              </button>
              <button
                type="button"
                className="event-show"
                disabled={disabled}
                aria-current={event.id === shownId}
                onClick={() => onShow(event)}
              >
                {description} ({describeMatchTime(match, event.seconds)})
              </button>
              {idToConfirm === event.id && !disabled ? (
                <span className="confirm" role="group" aria-label="Potwierdzenie usunięcia">
                  Usunąć na stałe?
                  <button type="button" className="danger" onClick={() => onDelete(event.id)}>
                    Tak, usuń
                  </button>
                  <button type="button" autoFocus onClick={() => setIdToConfirm(null)}>
                    Anuluj
                  </button>
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label={`Popraw: ${description}`}
                    onClick={() => onEdit(event)}
                  >
                    Popraw
                  </button>
                  <button
                    type="button"
                    className="danger"
                    disabled={disabled}
                    aria-label={`Usuń: ${description}`}
                    onClick={() => setIdToConfirm(event.id)}
                  >
                    Usuń
                  </button>
                </>
              )}
              {event.note && <p className="event-note">{event.note}</p>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
