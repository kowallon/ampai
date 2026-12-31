import { Choices } from '../match/Choices'
import { LANE_LABELS, toOptions } from '../match/matchLabels'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import type { RivalMatch } from './rival'
import {
  describeRivalMatch,
  ENDING_FILTER_LABELS,
  KIND_LABELS,
  POST_LABELS,
  SWING_LABELS,
} from './rivalLabels'
import { ALL_MATCHES, ALL_SET_PIECES, isFiltered, type SetPieceFilter } from './setPieceFilter'

type SetPieceFiltersProps = {
  filter: SetPieceFilter
  matches: RivalMatch[]
  /** How many set pieces are left and from how many matches. */
  result: string
  onFilter: (filter: SetPieceFilter) => void
}

/** They choose set pieces for the summary, the common map and the list at once. */
export function SetPieceFilters({ filter, matches, result, onFilter }: SetPieceFiltersProps) {
  return (
    <section
      className="card"
      aria-labelledby="set-piece-filters-heading"
      onClick={releaseFocusAfterMouseClick}
    >
      <h3 id="set-piece-filters-heading">Szukanie schematu</h3>
      <div className="filters">
        <Choices
          label="Rodzaj"
          options={withAll(KIND_LABELS)}
          chosen={filter.kind}
          onChoose={(kind) => onFilter({ ...filter, kind })}
        />
        <Choices
          label="Strona boiska"
          options={withAll(LANE_LABELS)}
          chosen={filter.side}
          onChoose={(side) => onFilter({ ...filter, side })}
        />
        <Choices
          label="Piłka"
          options={withAll(SWING_LABELS)}
          chosen={filter.swing}
          onChoose={(swing) => onFilter({ ...filter, swing })}
        />
        <Choices
          label="Słupek"
          options={withAll(POST_LABELS)}
          chosen={filter.post}
          onChoose={(post) => onFilter({ ...filter, post })}
        />
        <Choices
          label="Zakończenie"
          options={withAll(ENDING_FILTER_LABELS)}
          chosen={filter.ending}
          onChoose={(ending) => onFilter({ ...filter, ending })}
        />
        <Choices
          label="Mecz"
          options={[
            [ALL_MATCHES, 'Wszystkie'],
            ...matches.map((match): [string, string] => [match.id, describeRivalMatch(match)]),
          ]}
          chosen={filter.matchId}
          onChoose={(matchId) => onFilter({ ...filter, matchId })}
        />
        <p className="hint">
          Strona boiska to miejsce piłki, patrząc w kierunku ataku. „Brak odpowiedzi” pokazuje
          fragmenty, w których tego nie zaznaczono.
        </p>
      </div>
      <p role="status">
        {result}{' '}
        {isFiltered(filter) && (
          <button type="button" onClick={() => onFilter(ALL_SET_PIECES)}>
            Pokaż wszystkie
          </button>
        )}
      </p>
    </section>
  )
}

function withAll<Value extends string>(
  labels: Record<Value, string>,
): [Value | 'all' | 'missing', string][] {
  return [['all', 'Wszystkie'], ...toOptions(labels), ['missing', 'Brak odpowiedzi']]
}
