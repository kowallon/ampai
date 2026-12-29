import {
  correctStep,
  finishCorrection,
  getAttackPick,
  getDescribedStep,
  getStepPlayerNumbers,
  removeStep,
  setAttackPick,
  setStepPlayer,
  undoStep,
  type AttackDraft,
} from './attackDraft'
import { getDrawnSteps } from './attackSteps'
import { Choices } from './Choices'
import type { Match } from './match'
import { ATTACK_STEP_LABELS, describeStep, toOptions } from './matchLabels'

type StepFieldsProps = {
  match: Match
  draft: AttackDraft
  onDraft: (draft: AttackDraft) => void
}

/** Chooses what the next click on the pitch draws, and corrects what is already drawn. */
export function StepFields({ match, draft, onDraft }: StepFieldsProps) {
  const { steps, correctedIndex, runFrom } = draft
  const texts = getDrawnSteps(draft).map(({ number }, index) => describeStep(steps[index]!, number))
  const described = getDescribedStep(draft)
  const numbers = getStepPlayerNumbers(match, draft)

  return (
    <>
      <Choices
        label={
          correctedIndex === null
            ? 'Kliknięcie w boisko dodaje'
            : `Poprawiasz krok: ${texts[correctedIndex]}`
        }
        options={[
          ...toOptions(ATTACK_STEP_LABELS),
          // The start is marked again only when no step is being corrected.
          ...(correctedIndex === null ? [['start', 'Zmień miejsce początku'] as const] : []),
        ].map(([target, label]) => [target, label])}
        chosen={getAttackPick(draft)}
        onChoose={(target) => onDraft(setAttackPick(draft, target))}
      />
      {described !== null &&
        (numbers.length > 0 ? (
          <Choices
            label={`Zawodnik przy kroku: ${texts[described]} (nieobowiązkowy)`}
            options={numbers.map((number) => [number, String(number)])}
            chosen={steps[described]!.playerNumber}
            onChoose={(number) => onDraft(setStepPlayer(draft, number))}
          />
        ) : (
          <p className="hint">
            {draft.team
              ? 'Aby wybierać zawodników, wpisz ich numery w danych meczu.'
              : 'Numery zawodników pojawią się po wybraniu drużyny.'}
          </p>
        ))}
      <div className="toggles">
        <button
          type="button"
          // While correcting, it would remove another step than the coach is looking at.
          disabled={!runFrom && (steps.length === 0 || correctedIndex !== null)}
          onClick={() => onDraft(undoStep(draft))}
        >
          Cofnij krok
        </button>
        {correctedIndex !== null && (
          <button type="button" onClick={() => onDraft(finishCorrection(draft))}>
            Zakończ poprawianie kroku
          </button>
        )}
      </div>
      {steps.length > 0 && (
        <ol className="event-list step-list" aria-label="Kroki akcji">
          {texts.map((text, index) => (
            <li key={index} aria-current={index === correctedIndex ? 'step' : undefined}>
              <span className="step-text">{text}</span>
              <button
                type="button"
                aria-label={`Popraw krok: ${text}`}
                onClick={() => onDraft(correctStep(draft, index))}
              >
                Popraw
              </button>
              <button
                type="button"
                className="danger"
                aria-label={`Usuń krok: ${text}`}
                onClick={() => onDraft(removeStep(draft, index))}
              >
                Usuń
              </button>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}
