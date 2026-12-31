import { RemoveButton } from '../match/RemoveButton'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import type { Rival, RivalSetPiece } from './rival'
import { describeSetPieceWithMatch, getMissingParts } from './rivalLabels'
import { getDrawnSavedShot } from './setPieceDraft'
import { MapLegend, SetPieceMap } from './SetPieceMap'

type SetPieceListProps = {
  rival: Rival
  /** Those that fit the filters, in the order to show. */
  setPieces: RivalSetPiece[]
  shownId: string | null
  /** True while a set piece is being described. */
  disabled: boolean
  onShow: (setPiece: RivalSetPiece) => void
  onEdit: (setPiece: RivalSetPiece) => void
  onRemove: (id: string) => void
}

/** Set pieces from all matches of the rival side by side, each with its small map. */
export function SetPieceList({
  rival,
  setPieces,
  shownId,
  disabled,
  onShow,
  onEdit,
  onRemove,
}: SetPieceListProps) {
  return (
    <section
      className="card"
      aria-labelledby="set-pieces-heading"
      onClick={releaseFocusAfterMouseClick}
    >
      <h3 id="set-pieces-heading">Stałe fragmenty ({rival.setPieces.length})</h3>
      <p className="hint">
        {rival.setPieces.length === 0
          ? 'Nie ma jeszcze żadnego stałego fragmentu.'
          : disabled
            ? 'Najpierw zapisz albo anuluj otwarty wpis.'
            : 'Kliknij fragment albo jego mapę, aby włączyć nagranie i zobaczyć większą mapę.'}
      </p>
      {rival.setPieces.length > 0 && setPieces.length === 0 && (
        <p>Żaden fragment nie pasuje do wybranych filtrów.</p>
      )}
      {setPieces.some(({ ball }) => ball) && (
        <MapLegend
          label="Legenda małych map"
          drawn={setPieces.map((setPiece) => ({ ...setPiece, shot: getDrawnSavedShot(setPiece) }))}
        />
      )}
      <ul className="attack-cards">
        {setPieces.map((setPiece) => {
          const match = rival.matches.find(({ id }) => id === setPiece.matchId)
          const description = describeSetPieceWithMatch(setPiece, rival)
          const missing = getMissingParts(setPiece)
          return (
            <li
              key={setPiece.id}
              className={setPiece.id === shownId ? 'attack-card-shown' : undefined}
            >
              <button
                type="button"
                className="event-show"
                disabled={disabled}
                aria-current={setPiece.id === shownId}
                onClick={() => onShow(setPiece)}
              >
                {description}
              </button>
              {missing.length > 0 && (
                <span className="hint">Do uzupełnienia: {missing.join(', ')}</span>
              )}
              {match && setPiece.ball && (
                // The button above does the same, so the map is not another stop for the keyboard.
                <div
                  className={disabled ? undefined : 'set-piece-card-map'}
                  onClick={disabled ? undefined : () => onShow(setPiece)}
                >
                  <SetPieceMap
                    title="Mała mapa"
                    setPiece={setPiece}
                    size={match.pitch}
                    shot={getDrawnSavedShot(setPiece)}
                  />
                </div>
              )}
              {setPiece.note && <p className="event-note">{setPiece.note}</p>}
              <div className="toggles">
                <button
                  type="button"
                  disabled={disabled}
                  aria-label={`Popraw: ${description}`}
                  onClick={() => onEdit(setPiece)}
                >
                  Popraw
                </button>
                <RemoveButton
                  label="Usuń"
                  description={`Usuń: ${description}`}
                  question="Usunąć na stałe?"
                  confirmLabel="Tak, usuń"
                  disabled={disabled}
                  onRemove={() => onRemove(setPiece.id)}
                />
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
