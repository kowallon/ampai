import { Choices } from './Choices'
import {
  ALL_EVENTS,
  canChoosePlayer,
  changeFilter,
  getFilterPlayers,
  isFiltering,
  type EventFilter,
} from './eventFilter'
import type { Match, MatchEvent } from './match'
import {
  EVENT_LABELS,
  getTeamName,
  LOSS_RESULT_LABELS,
  SET_PIECE_RESULT_LABELS,
  SHOT_RESULT_LABELS,
  toOptions,
} from './matchLabels'

type EventFiltersProps = {
  match: Pick<Match, 'teams' | 'events'>
  filter: EventFilter
  disabled: boolean
  onFilter: (filter: EventFilter) => void
}

export function EventFilters({ match, filter, disabled, onFilter }: EventFiltersProps) {
  const change = (changes: Partial<EventFilter>) => onFilter(changeFilter(filter, changes))
  const hints = [
    filter.type === 'all' && 'Aby wybrać wynik, wskaż rodzaj akcji.',
    // Set pieces have no player, so choosing a team would not help.
    filter.team === 'all' && filter.type !== 'set-piece' && 'Aby wybrać zawodnika, wskaż drużynę.',
  ].filter((hint) => hint !== false)

  return (
    <fieldset className="filters" disabled={disabled}>
      <legend>Filtry</legend>
      <Choices
        label="Drużyna"
        options={[
          ['all', 'Obie'],
          ['home', getTeamName(match, 'home')],
          ['away', getTeamName(match, 'away')],
        ]}
        chosen={filter.team}
        onChoose={(team) => change({ team })}
      />
      <Choices
        label="Rodzaj akcji"
        options={[['all', 'Wszystkie'], ...toOptions(EVENT_LABELS)]}
        chosen={filter.type}
        onChoose={(type) => change({ type })}
      />
      <Choices<EventFilter['half']>
        label="Połowa"
        options={[
          ['all', 'Obie'],
          [1, '1. połowa'],
          [2, '2. połowa'],
        ]}
        chosen={filter.half}
        onChoose={(half) => change({ half })}
      />
      {filter.type !== 'all' && (
        <Choices<EventFilter['result']>
          label="Wynik akcji"
          options={[['all', 'Wszystkie'], ...getResultOptions(filter.type)]}
          chosen={filter.result}
          onChoose={(result) => change({ result })}
        />
      )}
      {canChoosePlayer(filter) && (
        <Choices<EventFilter['player']>
          label="Zawodnik"
          options={[
            ['all', 'Wszyscy'],
            ...getFilterPlayers(match.events, filter).map(
              (player): [EventFilter['player'], string] => [
                player,
                player === 'unknown' ? 'Nieznany' : String(player),
              ],
            ),
          ]}
          chosen={filter.player}
          onChoose={(player) => change({ player })}
        />
      )}
      {isFiltering(filter) && (
        <button type="button" onClick={() => onFilter(ALL_EVENTS)}>
          Wyczyść filtry
        </button>
      )}
      {hints.length > 0 && <p className="hint">{hints.join(' ')}</p>}
    </fieldset>
  )
}

function getResultOptions(type: MatchEvent['type']): [MatchEvent['result'], string][] {
  switch (type) {
    case 'shot':
      return toOptions(SHOT_RESULT_LABELS)
    case 'set-piece':
      return toOptions(SET_PIECE_RESULT_LABELS)
    case 'dangerous-loss':
      return toOptions(LOSS_RESULT_LABELS)
  }
}
