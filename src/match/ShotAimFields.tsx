import type { MouseEvent } from 'react'
import { Choices } from './Choices'
import type { Match } from './match'
import type { EventDraft } from './matchEvents'
import { GOALKEEPER_HAND_LABELS, toOptions } from './matchLabels'
import {
  AIM_MARGIN,
  getAim,
  getGoalkeeperHand,
  GOAL_THIRDS,
  setDraftAim,
  toAim,
} from './shotAim'

/** The goal is 5 m wide and 2 m high, and its width is 100 units, the same as in the saved aim. */
const GOAL_HEIGHT = 40
const SPACE_ABOVE = 12
const SPACE_BELOW = 6

type ShotAimFieldsProps = {
  match: Match
  draft: EventDraft
  onDraft: (draft: EventDraft) => void
}

/** Optional answers about a shot that reached the goal line: where it went and past which hand. */
export function ShotAimFields({ match, draft, onDraft }: ShotAimFieldsProps) {
  const aim = getAim(draft)

  const pick = (event: MouseEvent<SVGSVGElement>) => {
    const area = event.currentTarget.querySelector('.goal-area')!
    onDraft(setDraftAim(draft, toAim(event.clientX, area.getBoundingClientRect())))
  }

  return (
    <>
      <div>
        <div>Gdzie leciała piłka? (nieobowiązkowe)</div>
        <p className="hint">
          Bramka oczami strzelca. Liczy się tylko strona, a nie wysokość.
          {draft.shotResult === 'missed' &&
            ' Kliknij obok bramki albo między słupkami, gdy piłka poszła nad nią.'}
        </p>
        <svg
          className="goal"
          viewBox={`${-AIM_MARGIN} ${-SPACE_ABOVE} ${100 + 2 * AIM_MARGIN} ${SPACE_ABOVE + GOAL_HEIGHT + SPACE_BELOW}`}
          role="img"
          aria-label={`Bramka oczami strzelca: ${aim === null ? 'cel niezaznaczony' : 'cel zaznaczony'}`}
          onClick={pick}
        >
          {/* No outline here, because it would make the measured rectangle wider. */}
          <rect
            className="goal-area"
            x={-AIM_MARGIN}
            y={-SPACE_ABOVE}
            width={100 + 2 * AIM_MARGIN}
            height={SPACE_ABOVE + GOAL_HEIGHT + SPACE_BELOW}
          />
          {GOAL_THIRDS.map((x) => (
            <line key={x} className="goal-third" x1={x} y1={0} x2={x} y2={GOAL_HEIGHT} />
          ))}
          <path
            className="goal-frame"
            d={`M ${-AIM_MARGIN} ${GOAL_HEIGHT} H ${100 + AIM_MARGIN} M 0 ${GOAL_HEIGHT} V 0 H 100 V ${GOAL_HEIGHT}`}
          />
          {aim !== null && (
            <line className="goal-aim" x1={aim} y1={-SPACE_ABOVE} x2={aim} y2={GOAL_HEIGHT} />
          )}
        </svg>
        {aim !== null && (
          <button type="button" onClick={() => onDraft({ ...draft, aim: null })}>
            Usuń cel strzału
          </button>
        )}
      </div>
      <Choices
        label="Ręka bramkarza, jego lewa lub prawa (nieobowiązkowe)"
        options={toOptions(GOALKEEPER_HAND_LABELS)}
        chosen={getGoalkeeperHand(match, draft)}
        onChoose={(goalkeeperHand) => onDraft({ ...draft, goalkeeperHand })}
      />
    </>
  )
}
