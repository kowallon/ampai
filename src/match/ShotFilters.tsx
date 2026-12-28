import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import { Choices } from './Choices'
import {
  HAND_SIDE_LABELS,
  HEIGHT_LABELS,
  LANE_LABELS,
  SHOT_FILTER_LABELS,
  toOptions,
  ZONE_LABELS,
} from './matchLabels'
import type { ShotFilter } from './shotFilter'

type ShotFiltersProps = {
  filter: ShotFilter
  onFilter: (filter: ShotFilter) => void
}

export function ShotFilters({ filter, onFilter }: ShotFiltersProps) {
  return (
    <div className="shot-filters no-print" onClick={releaseFocusAfterMouseClick}>
      <Choices
        label="Wynik strzału"
        options={toOptions(SHOT_FILTER_LABELS)}
        chosen={filter.result}
        onChoose={(result) => onFilter({ ...filter, result })}
      />
      <Choices
        label="Strona bramkarza"
        options={[['all', 'Wszystkie'], ...toOptions(HAND_SIDE_LABELS)]}
        chosen={filter.hand}
        onChoose={(hand) => onFilter({ ...filter, hand })}
      />
      <Choices
        label="Wysokość strzału"
        options={[['all', 'Wszystkie'], ...toOptions(HEIGHT_LABELS)]}
        chosen={filter.height}
        onChoose={(height) => onFilter({ ...filter, height })}
      />
      <Choices
        label="Strefa: długość boiska"
        options={[['all', 'Wszystkie'], ...toOptions(ZONE_LABELS)]}
        chosen={filter.zone}
        onChoose={(zone) => onFilter({ ...filter, zone })}
      />
      <Choices
        label="Strefa: szerokość boiska"
        options={[['all', 'Wszystkie'], ...toOptions(LANE_LABELS)]}
        chosen={filter.lane}
        onChoose={(lane) => onFilter({ ...filter, lane })}
      />
    </div>
  )
}

/** The chosen conditions in words, also for paper, where the buttons are not visible. */
export function describeFilter({ result, hand, height, zone, lane }: ShotFilter): string {
  return [
    result !== 'all' && `wynik: ${SHOT_FILTER_LABELS[result]}`,
    hand !== 'all' && `strona bramkarza: ${HAND_SIDE_LABELS[hand]}`,
    height !== 'all' && `wysokość: ${HEIGHT_LABELS[height]}`,
    zone !== 'all' && `długość boiska: ${ZONE_LABELS[zone]}`,
    lane !== 'all' && `szerokość boiska: ${LANE_LABELS[lane]}`,
  ]
    .filter((part) => part !== false)
    .join(', ')
}
