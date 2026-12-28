import type { MouseEvent } from 'react'
import { Choices } from './Choices'
import type { Match } from './match'
import type { EventDraft } from './matchEvents'
import { GOALKEEPER_HAND_LABELS, HEIGHT_LABELS, toOptions } from './matchLabels'
import {
  AIM_ABOVE,
  AIM_BELOW,
  AIM_MARGIN,
  getAim,
  getAimHeight,
  getGoalkeeperHand,
  getHeightLevel,
  GOAL_THIRDS,
  HIGH_FROM,
  setDraftAim,
  toAim,
} from './shotAim'

/** The goal is 5 m wide and 2 m high, and its width is 100 units, the same as in the saved aim. */
const GOAL_HEIGHT = 40
const toY = (aimHeight: number) => GOAL_HEIGHT * (1 - aimHeight / 100)
const TOP = toY(100 + AIM_ABOVE)
const DRAWING_HEIGHT = toY(-AIM_BELOW) - TOP

type ShotAimFieldsProps = {
  match: Match
  draft: EventDraft
  onDraft: (draft: EventDraft) => void
}

/** Optional answers about a shot that reached the goal line: where it went and past which hand. */
export function ShotAimFields({ match, draft, onDraft }: ShotAimFieldsProps) {
  const aim = getAim(draft)
  const aimHeight = getAimHeight(draft)
  const level = getHeightLevel({ aimHeight })

  const pick = (event: MouseEvent<SVGSVGElement>) => {
    const area = event.currentTarget.querySelector('.goal-area')!
    onDraft(setDraftAim(draft, toAim(event, area.getBoundingClientRect())))
  }

  return (
    <>
      <div>
        <div>Gdzie leciała piłka? (nieobowiązkowe)</div>
        <p className="hint">
          Bramka oczami strzelca. Kliknij miejsce, w którym piłka minęła linię bramkową.
          {draft.shotResult === 'missed' &&
            ' Kliknięcie w bramkę oznacza strzał nad poprzeczką.'}
          {aim !== null && aimHeight === null && ' Ten strzał nie ma jeszcze wysokości.'}
        </p>
        <svg
          className="goal"
          viewBox={`${-AIM_MARGIN} ${TOP} ${100 + 2 * AIM_MARGIN} ${DRAWING_HEIGHT}`}
          role="img"
          aria-label={`Bramka oczami strzelca: ${aim === null ? 'cel niezaznaczony' : `cel zaznaczony, ${level ? HEIGHT_LABELS[level].toLowerCase() : 'bez wysokości'}`}`}
          onClick={pick}
        >
          {/* No outline here, because it would make the measured rectangle wider. */}
          <rect
            className="goal-area"
            x={-AIM_MARGIN}
            y={TOP}
            width={100 + 2 * AIM_MARGIN}
            height={DRAWING_HEIGHT}
          />
          {GOAL_THIRDS.map((x) => (
            <line key={x} className="goal-third" x1={x} y1={0} x2={x} y2={GOAL_HEIGHT} />
          ))}
          <line className="goal-third" x1={0} y1={toY(HIGH_FROM)} x2={100} y2={toY(HIGH_FROM)} />
          <path
            className="goal-frame"
            d={`M ${-AIM_MARGIN} ${GOAL_HEIGHT} H ${100 + AIM_MARGIN} M 0 ${GOAL_HEIGHT} V 0 H 100 V ${GOAL_HEIGHT}`}
          />
          {/* A shot saved before heights existed has only a side, so it gets a line. */}
          {aim !== null && aimHeight === null && (
            <line className="goal-aim" x1={aim} y1={TOP} x2={aim} y2={GOAL_HEIGHT} />
          )}
          {aim !== null && aimHeight !== null && (
            <circle className="goal-ball" cx={aim} cy={toY(aimHeight)} r={3} />
          )}
        </svg>
        {aim !== null && (
          <button type="button" onClick={() => onDraft({ ...draft, aim: null, aimHeight: null })}>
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
