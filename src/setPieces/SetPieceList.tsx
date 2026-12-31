import { RemoveButton } from '../match/RemoveButton'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import { sortSetPieces, type Rival, type RivalSetPiece } from './rival'
import { describeRivalMatch, describeSetPiece, getMissingParts } from './rivalLabels'

type SetPieceListProps = {
  rival: Rival
  shownId: string | null
  /** True while a set piece is being described. */
  disabled: boolean
  onShow: (setPiece: RivalSetPiece) => void
  onEdit: (setPiece: RivalSetPiece) => void
  onRemove: (id: string) => void
}

/** Set pieces from all matches of the rival. */
export function SetPieceList({
  rival,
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
            : 'Kliknij fragment, aby włączyć jego nagranie i zobaczyć mapę.'}
      </p>
      <ul className="event-list">
        {sortSetPieces(rival).map((setPiece) => {
          const match = rival.matches.find(({ id }) => id === setPiece.matchId)
          const description = `${describeSetPiece(setPiece)}${match ? `, ${describeRivalMatch(match)}` : ''}`
          const missing = getMissingParts(setPiece)
          return (
            <li key={setPiece.id}>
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
            </li>
          )
        })}
      </ul>
    </section>
  )
}
