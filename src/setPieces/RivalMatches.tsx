import { RemoveButton } from '../match/RemoveButton'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import { countSetPieces, sortRivalMatches, type Rival } from './rival'
import { describeMatchRemoval, describeRivalMatch } from './rivalLabels'

type RivalMatchesProps = {
  rival: Rival
  openId: string | null
  /** True while a set piece is being described: another match would change its video. */
  disabled: boolean
  onOpen: (id: string) => void
  onAdd: () => void
  onRemove: (id: string) => void
}

export function RivalMatches({
  rival,
  openId,
  disabled,
  onOpen,
  onAdd,
  onRemove,
}: RivalMatchesProps) {
  return (
    <section
      className="card"
      aria-labelledby="rival-matches-heading"
      onClick={releaseFocusAfterMouseClick}
    >
      <div className="heading-row">
        <h3 id="rival-matches-heading">Mecze ({rival.matches.length})</h3>
        <button type="button" className="primary" disabled={disabled} onClick={onAdd}>
          Dodaj mecz
        </button>
      </div>
      {rival.matches.length === 0 && (
        <p>Nie ma jeszcze żadnego meczu. Dodaj pierwszy, a potem wklej link do nagrania.</p>
      )}
      <ul className="event-list">
        {sortRivalMatches(rival.matches).map((match) => {
          const description = describeRivalMatch(match)
          const count = countSetPieces(rival, match.id)
          return (
            <li key={match.id}>
              <button
                type="button"
                className="event-show"
                disabled={disabled}
                aria-current={match.id === openId}
                onClick={() => onOpen(match.id)}
              >
                {description} (stałe fragmenty: {count}
                {!match.video && ', bez nagrania'})
              </button>
              <RemoveButton
                label="Usuń"
                description={`Usuń mecz: ${description}`}
                question={describeMatchRemoval(count)}
                confirmLabel="Tak, usuń"
                disabled={disabled}
                onRemove={() => onRemove(match.id)}
              />
            </li>
          )
        })}
      </ul>
    </section>
  )
}
