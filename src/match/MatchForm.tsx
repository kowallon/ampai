import { useEffect, useState } from 'react'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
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
import { getTeamName, TEAM_LABELS } from './matchLabels'
import { listMatches } from './matchStore'
import { getTeamNames } from './teamNames'

type MatchFormProps = {
  match: Match
  onChange: (update: (match: Match) => Match) => void
}

export function MatchForm({ match, onChange }: MatchFormProps) {
  const teamNames = useSavedTeamNames(match.id)

  return (
    <form className="card match-form" onSubmit={(event) => event.preventDefault()}>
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
        <TeamFields side="home" match={match} teamNames={teamNames} onChange={onChange} />
        <TeamFields side="away" match={match} teamNames={teamNames} onChange={onChange} />
      </div>
      <OwnTeamField match={match} onChange={onChange} />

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

/** Names from the other matches; this one would suggest what the coach is just typing. */
function useSavedTeamNames(currentId: string): string[] {
  const [names, setNames] = useState<string[]>([])

  useEffect(() => {
    let cancelled = false
    listMatches().then(
      (matches) => {
        if (!cancelled) setNames(getTeamNames(matches.filter(({ id }) => id !== currentId)))
      },
      // Suggestions are only a help, so without them the form simply works as before.
      () => {},
    )
    return () => {
      cancelled = true
    }
  }, [currentId])

  return names
}

function OwnTeamField({ match, onChange }: MatchFormProps) {
  const sides: TeamSide[] = ['home', 'away']

  return (
    <div>
      <div>Moja drużyna</div>
      <div className="toggles" role="group" aria-label="Moja drużyna">
        {sides.map((side) => (
          <button
            key={side}
            type="button"
            aria-pressed={match.ownTeam === side}
            onClick={(event) => {
              onChange((current) => ({ ...current, ownTeam: side }))
              releaseFocusAfterMouseClick(event)
            }}
          >
            {getTeamName(match, side)}
          </button>
        ))}
      </div>
    </div>
  )
}

type TeamFieldsProps = MatchFormProps & { side: TeamSide; teamNames: string[] }

function TeamFields({ side, match, teamNames, onChange }: TeamFieldsProps) {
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
        suggestions={teamNames}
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
