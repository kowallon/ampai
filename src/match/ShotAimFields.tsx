import { Choices } from './Choices'
import { GoalPicker } from './GoalPicker'
import type { Match } from './match'
import type { EventDraft } from './matchEvents'
import { GOALKEEPER_HAND_LABELS, toOptions } from './matchLabels'
import { getGoalkeeperHand } from './shotAim'

type ShotAimFieldsProps = {
  match: Match
  draft: EventDraft
  onDraft: (draft: EventDraft) => void
}

/** Optional answers about a shot that reached the goal line: where it went and past which hand. */
export function ShotAimFields({ match, draft, onDraft }: ShotAimFieldsProps) {
  return (
    <>
      <GoalPicker
        result={draft.shotResult}
        marked={draft}
        onAim={(aim) => onDraft({ ...draft, ...aim })}
      />
      <Choices
        label="Ręka bramkarza, jego lewa lub prawa (nieobowiązkowe)"
        options={toOptions(GOALKEEPER_HAND_LABELS)}
        chosen={getGoalkeeperHand(match, draft)}
        onChoose={(goalkeeperHand) => onDraft({ ...draft, goalkeeperHand })}
      />
    </>
  )
}
