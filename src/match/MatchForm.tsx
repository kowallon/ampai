import { Field } from './Field'
import type { Match, Team, TeamSide } from './match'
import {
  formatNumber,
  formatPlayers,
  parseDate,
  parseGoals,
  parseHalfMinutes,
  parseMeters,
  parsePlayers,
  parseText,
} from './matchFields'
import { TEAM_LABELS } from './matchLabels'

type MatchFormProps = {
  match: Match
  onChange: (update: (match: Match) => Match) => void
}

export function MatchForm({ match, onChange }: MatchFormProps) {
  return (
    <form className="match-form" onSubmit={(event) => event.preventDefault()}>
      <div className="fields">
        <Field
          label="Data"
          type="date"
          max="9999-12-31"
          initialText={match.date}
          parse={parseDate}
          onValue={(date) => onChange((current) => ({ ...current, date }))}
        />
        <Field
          label="Rozgrywki"
          initialText={match.competition}
          parse={parseText}
          onValue={(competition) => onChange((current) => ({ ...current, competition }))}
        />
      </div>

      <div className="fields">
        <TeamFields side="home" match={match} onChange={onChange} />
        <TeamFields side="away" match={match} onChange={onChange} />
      </div>

      <div className="fields">
        <Field
          label="Długość połowy (min)"
          inputMode="numeric"
          initialText={formatNumber(match.halfMinutes)}
          parse={parseHalfMinutes}
          onValue={(halfMinutes) => onChange((current) => ({ ...current, halfMinutes }))}
        />
        <Field
          label="Długość boiska (m)"
          inputMode="decimal"
          initialText={formatNumber(match.pitch.lengthMeters)}
          parse={parseMeters}
          onValue={(lengthMeters) =>
            onChange((current) => ({ ...current, pitch: { ...current.pitch, lengthMeters } }))
          }
        />
        <Field
          label="Szerokość boiska (m)"
          inputMode="decimal"
          initialText={formatNumber(match.pitch.widthMeters)}
          parse={parseMeters}
          onValue={(widthMeters) =>
            onChange((current) => ({ ...current, pitch: { ...current.pitch, widthMeters } }))
          }
        />
      </div>
    </form>
  )
}

function TeamFields({ side, match, onChange }: MatchFormProps & { side: TeamSide }) {
  const team = match.teams[side]
  const changeTeam = (changes: Partial<Team>) =>
    onChange((current) => ({
      ...current,
      teams: { ...current.teams, [side]: { ...current.teams[side], ...changes } },
    }))

  return (
    <fieldset>
      <legend>{TEAM_LABELS[side]}</legend>
      <Field
        label="Nazwa drużyny"
        initialText={team.name}
        parse={parseText}
        onValue={(name) => changeTeam({ name })}
      />
      <Field
        label="Numery zawodników"
        placeholder="1, 7, 10"
        initialText={formatPlayers(team.players)}
        parse={(text) => parsePlayers(text, team.players)}
        onValue={(players) => changeTeam({ players })}
      />
      <Field
        label="Gole"
        inputMode="numeric"
        initialText={formatNumber(match.score[side])}
        parse={parseGoals}
        onValue={(goals) =>
          onChange((current) => ({ ...current, score: { ...current.score, [side]: goals } }))
        }
      />
    </fieldset>
  )
}
