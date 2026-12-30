import type { Match } from '../match/match'
import { teamAddress } from '../match/matchAddress'
import { formatCount, MATCH_FORMS } from './counts'
import { getTeams } from './teamData'

/** Teams from all saved matches. Nothing is shown until some team has a name. */
export function TeamList({ matches }: { matches: Match[] }) {
  const teams = getTeams(matches)
  if (teams.length === 0) return null
  return (
    <section className="card" aria-labelledby="teams-heading">
      <h2 id="teams-heading">Drużyny</h2>
      <p className="hint">Mapy strzałów i kluczowych akcji ze wszystkich meczów drużyny.</p>
      <ul className="match-list">
        {teams.map(({ name, count }) => (
          <li key={name}>
            <a href={teamAddress(name)}>{name}</a>
            <span>{formatCount(count, MATCH_FORMS)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
