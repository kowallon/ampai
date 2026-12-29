import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import { findDifferentPass } from './assistHints'
import { getMissingParts, sortAttacks } from './attacks'
import type { Attack, Match } from './match'
import { describeAttack, describeMatchTime, describePlayer } from './matchLabels'
import { RemoveButton } from './RemoveButton'

type AttackListProps = {
  match: Match
  /** The attack whose start is shown on the pitch. */
  shownId: string | null
  /** True while an event or an attack is being described. */
  disabled: boolean
  onShow: (attack: Attack) => void
  onEdit: (attack: Attack) => void
  onDelete: (id: string) => void
}

/** Key actions in the order of the recording. */
export function AttackList({
  match,
  shownId,
  disabled,
  onShow,
  onEdit,
  onDelete,
}: AttackListProps) {
  return (
    <section
      className="card"
      aria-labelledby="attacks-heading"
      onClick={releaseFocusAfterMouseClick}
    >
      <h3 id="attacks-heading">Kluczowe akcje ({match.attacks.length})</h3>
      <p className="hint">
        {match.attacks.length === 0
          ? 'Nie ma jeszcze żadnej. Zaznacz początek klawiszem A albo wybierz „Dodaj przebieg akcji” przy zapisanym strzale.'
          : disabled
            ? 'Najpierw zapisz albo anuluj otwarty wpis.'
            : 'Kliknij akcję, aby przewinąć film do jej początku.'}
      </p>
      <ul className="event-list">
        {sortAttacks(match.attacks).map((attack) => {
          const description = describeAttack(match, attack)
          const missing = getMissingParts(attack)
          const pass = findDifferentPass(match, attack)
          return (
            <li key={attack.id}>
              <button
                type="button"
                className="event-show"
                disabled={disabled}
                aria-current={attack.id === shownId}
                onClick={() => onShow(attack)}
              >
                {description} ({describeMatchTime(match, attack.startSeconds)})
              </button>
              <button
                type="button"
                disabled={disabled}
                aria-label={`Popraw: ${description}`}
                onClick={() => onEdit(attack)}
              >
                {missing.length > 0 ? 'Uzupełnij' : 'Popraw'}
              </button>
              <RemoveButton
                label="Usuń"
                description={`Usuń: ${description}`}
                question={
                  attack.end?.kind === 'shot'
                    ? 'Usunąć akcję na stałe? Strzał zostanie.'
                    : 'Usunąć akcję na stałe?'
                }
                confirmLabel="Tak, usuń"
                disabled={disabled}
                onRemove={() => onDelete(attack.id)}
              />
              {missing.length > 0 && (
                <p className="event-note">
                  <strong>Niedokończona.</strong> Brakuje: {missing.join(', ')}.
                </p>
              )}
              {pass && (
                <p className="event-note">
                  Asysta zapisana przy golu różni się od ostatniego podania na rysunku (
                  {describePlayer(pass.playerNumber)}). Jeśli to pomyłka, popraw gola albo
                  rysunek.
                </p>
              )}
              {attack.note && <p className="event-note">{attack.note}</p>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
