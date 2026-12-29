import { useState } from 'react'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import { findAttackOfShot } from './attacks'
import type { Match, MatchEvent, Shot } from './match'
import { isGoal, sortEvents } from './matchEvents'
import { describeEvent, describeMatchTime, describeReleased } from './matchLabels'

type EventListProps = {
  match: Match
  /** The event whose place is shown on the pitch. */
  shownId: string | null
  /** True while an event or a key action is being described. */
  disabled: boolean
  onShow: (event: MatchEvent) => void
  onEdit: (event: MatchEvent) => void
  /** Adds the event to the report or takes it out. */
  onHighlight: (id: string) => void
  onDelete: (event: MatchEvent) => void
  /** Describes how the shot came about. */
  onAddAttack: (shot: Shot) => void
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
  onAddAttack,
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
            ? 'Najpierw zapisz albo anuluj otwarty wpis.'
            : 'Kliknij akcję, aby przewinąć film i zobaczyć jej miejsce na boisku. Gwiazdka dodaje ją do wyróżnionych zdarzeń w raporcie; gole są tam zawsze.'}
      </p>
      <ul className="event-list">
        {sortEvents(match.events).map((event) => {
          const description = describeEvent(match, event)
          const attack = findAttackOfShot(match.attacks, event.id)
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
                  Usunąć na stałe?{attack && ` ${describeReleased(attack)}`}
                  <button type="button" className="danger" onClick={() => onDelete(event)}>
                    Tak, usuń
                  </button>
                  <button type="button" autoFocus onClick={() => setIdToConfirm(null)}>
                    Anuluj
                  </button>
                </span>
              ) : (
                <>
                  {event.type === 'shot' && !attack && (
                    <button
                      type="button"
                      disabled={disabled}
                      aria-label={`Dodaj przebieg akcji: ${description}`}
                      onClick={() => onAddAttack(event)}
                    >
                      Dodaj przebieg akcji
                    </button>
                  )}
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
