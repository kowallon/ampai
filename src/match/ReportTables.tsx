import type { Match, SetPiece, TeamSide } from './match'
import { getTeamName, SET_PIECE_KIND_LABELS } from './matchLabels'
import { LANES, ZONES, type Lane, type MatchStats, type TeamStats, type Zone } from './statistics'

type TableProps = { match: Match; stats: MatchStats }

const COMPARED: [label: string, field: 'goals' | 'shots' | 'shotsOnTarget' | 'dangerousLosses'][] = [
  ['Gole', 'goals'],
  ['Strzały', 'shots'],
  ['Strzały celne', 'shotsOnTarget'],
  ['Groźne straty', 'dangerousLosses'],
]

export function ComparisonTable({ match, stats }: TableProps) {
  const [first, second] = stats.halves
  return (
    <TeamsTable
      match={match}
      corner="Porównanie"
      columns={['1. poł.', '2. poł.', 'Razem']}
      rows={COMPARED.map(([label, field]) => [
        label,
        (side) => [first, second, stats.total].map((period) => period[side][field]),
      ])}
    />
  )
}

export function SetPiecesTable({ match, stats }: TableProps) {
  const kinds = Object.entries(SET_PIECE_KIND_LABELS) as [SetPiece['kind'], string][]
  return (
    <TeamsTable
      match={match}
      corner="Rodzaj"
      columns={['Liczba', 'Strzał', 'Gol']}
      rows={kinds.map(([kind, label]) => [
        label,
        (side) => {
          const { count, shots, goals } = stats.total[side].setPieces[kind]
          return [count, shots, goals]
        },
      ])}
    />
  )
}

type TeamsTableProps = {
  match: Match
  corner: string
  columns: string[]
  rows: [label: string, getValues: (side: TeamSide) => number[]][]
}

/** The same columns for both teams, side by side. */
function TeamsTable({ match, corner, columns, rows }: TeamsTableProps) {
  const sides: TeamSide[] = ['home', 'away']
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th rowSpan={2} scope="col">
              {corner}
            </th>
            {sides.map((side) => (
              <th key={side} colSpan={columns.length} scope="colgroup" className="team-start">
                {getTeamName(match, side)}
              </th>
            ))}
          </tr>
          <tr>
            {sides.map((side) =>
              columns.map((column, index) => (
                <th key={side + column} scope="col" className={index === 0 ? 'team-start' : ''}>
                  {column}
                </th>
              )),
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, getValues]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {sides.map((side) =>
                getValues(side).map((value, index) => (
                  <td key={side + columns[index]} className={index === 0 ? 'team-start' : ''}>
                    {value}
                  </td>
                )),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function PlayersTable({ team, stats }: { team: string; stats: TeamStats }) {
  if (stats.players.length === 0) return <p>{team}: brak akcji zawodników.</p>
  return (
    <div className="table-scroll">
      <table>
        <caption>{team}</caption>
        <thead>
          <tr>
            <th scope="col">Nr</th>
            <th scope="col">Strzały</th>
            <th scope="col">Gole</th>
            <th scope="col">Asysty</th>
            <th scope="col">Groźne straty</th>
          </tr>
        </thead>
        <tbody>
          {stats.players.map((player) => (
            <tr key={player.number}>
              <th scope="row">{player.number ?? 'Nieznany'}</th>
              <td>{player.shots}</td>
              <td>{player.goals}</td>
              <td>{player.assists}</td>
              <td>{player.dangerousLosses}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const ZONE_LABELS: Record<Zone, string> = { defence: 'Obrona', middle: 'Środek', attack: 'Atak' }
const LANE_LABELS: Record<Lane, string> = {
  left: 'Lewa strona',
  center: 'Środek',
  right: 'Prawa strona',
}

/** Laid out like the pitch on the shot map: the attack is on the right, the left side at the top. */
export function AssistsTable({ team, stats }: { team: string; stats: TeamStats }) {
  const { passes, sectors, none, unfilled } = stats.assists
  if (passes + none + unfilled === 0) return <p>{team}: brak goli po strzałach.</p>
  return (
    <div>
      <div className="table-scroll">
        <table>
          <caption>{team}</caption>
          <thead>
            <tr>
              <th scope="col">Miejsce podania</th>
              {ZONES.map((zone) => (
                <th key={zone} scope="col">
                  {ZONE_LABELS[zone]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {LANES.map((lane) => (
              <tr key={lane}>
                <th scope="row">{LANE_LABELS[lane]}</th>
                {ZONES.map((zone) => (
                  <td key={zone}>{sectors[zone][lane]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        Gole z asystą: {passes}, bez asysty: {none}
        {unfilled > 0 && `, asysta nieuzupełniona: ${unfilled}`}.
      </p>
    </div>
  )
}
