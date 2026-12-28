import { useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import { formatTime } from '../player/time'
import type { PlayerCommands } from '../player/useYouTubePlayer'
import { VideoPlayer } from '../player/VideoPlayer'
import { formatYouTubeLink } from '../player/youtubeLink'
import type { Match, MatchEvent, Shot, TeamSide } from './match'
import { matchAddress } from './matchAddress'
import { getHighlights, sortEvents } from './matchEvents'
import {
  describeAction,
  describeMatchTime,
  formatDate,
  formatMatchTitle,
  getTeamName,
} from './matchLabels'
import { LoadMessage, SaveMessage } from './MatchStatus'
import {
  AssistsTable,
  ComparisonTable,
  DirectionsTable,
  PlayersTable,
  SetPiecesTable,
} from './ReportTables'
import { ALL_SHOTS, filterShots } from './shotFilter'
import { describeFilter, ShotFilters } from './ShotFilters'
import { ShotMap } from './ShotMap'
import { calculateStats, type MatchStats, type TeamStats } from './statistics'
import { useSavedMatch, type UnsavedMatchRef } from './useSavedMatch'

type ReportScreenProps = {
  id: string
  unsavedRef: UnsavedMatchRef
}

export function ReportScreen({ id, unsavedRef }: ReportScreenProps) {
  const { match, loadProblem, saveStatus, change } = useSavedMatch(id, unsavedRef)
  const pageTitle = match && `Raport: ${formatMatchTitle(match)}, ${formatDate(match.date)}`

  // The browser suggests the title of the page as the name of the PDF file.
  useEffect(() => {
    if (!pageTitle) return
    const previous = document.title
    // A colon is not allowed in file names on Windows.
    document.title = pageTitle.replaceAll(':', '-')
    return () => {
      document.title = previous
    }
  }, [pageTitle])

  return (
    <>
      <a className="no-print" href={matchAddress(id)}>
        ← Mecz
      </a>
      {match ? (
        <Report match={match} onChange={change}>
          <SaveMessage status={saveStatus} onRetry={() => change((current) => current)} />
        </Report>
      ) : (
        <LoadMessage problem={loadProblem} />
      )}
    </>
  )
}

type ReportProps = {
  match: Match
  onChange: (update: (match: Match) => Match) => void
  /** Shown below the only field that can be changed here. */
  children: ReactNode
}

function Report({ match, onChange, children }: ReportProps) {
  const videoRef = useRef<HTMLDivElement>(null)
  const [player, setPlayer] = useState<PlayerCommands | null>(null)
  /** The only shot on the map, chosen on the map or on the list. */
  const [shownShotId, setShownShotId] = useState<string | null>(null)
  const stats = calculateStats(match)
  const [hidesRival, setHidesRival] = useState(false)
  const rival: TeamSide = match.ownTeam === 'home' ? 'away' : 'home'
  // Everything below that belongs to a team goes through this list, so nothing hidden can stay.
  const sides = hidesRival ? [match.ownTeam] : [match.ownTeam, rival]

  const show = (event: MatchEvent) => {
    player?.seekTo(event.seconds)
    videoRef.current?.scrollIntoView({ block: 'nearest' })
    if (event.type === 'shot') setShownShotId(event.id)
  }

  return (
    <article className="report">
      <h2>Raport: {formatMatchTitle(match)}</h2>
      <p>
        {formatDate(match.date)}
        {match.competition && `, ${match.competition}`}
      </p>
      <button className="no-print" type="button" onClick={() => window.print()}>
        Drukuj lub zapisz jako PDF
      </button>
      <label className="checkbox no-print">
        <input
          type="checkbox"
          checked={hidesRival}
          onChange={(event) => {
            setHidesRival(event.target.checked)
            setShownShotId(null)
          }}
        />
        Ukryj dane rywala ({getTeamName(match, rival)})
      </label>

      {match.video && (
        <div className="report-video no-print" ref={videoRef}>
          <VideoPlayer
            link={match.video}
            describeTime={(seconds) => describeMatchTime(match, seconds)}
            onSecond={ignoreSecond}
            onCommands={setPlayer}
          />
        </div>
      )}

      <Warnings match={match} stats={stats} sides={sides} />

      <section aria-labelledby="comparison-heading">
        <h3 id="comparison-heading">Porównanie drużyn</h3>
        <ComparisonTable match={match} stats={stats} sides={sides} />
        <OwnGoals match={match} stats={stats} sides={sides} />
      </section>

      <ShotMaps
        match={match}
        sides={sides}
        shownId={shownShotId}
        onShow={show}
        onClearShown={() => setShownShotId(null)}
      />

      <section aria-labelledby="directions-heading">
        <h3 id="directions-heading">Kierunek strzałów</h3>
        <p className="hint">
          Strony bramki to jej skrajne trzecie części, a środek to część środkowa. „Nisko” to
          dolna połowa bramki, a „wysoko” górna i strzały nad nią. Z kilku strzałów nie wynika jeszcze
          wniosek.
        </p>
        <TeamTables match={match} stats={stats} sides={sides} Table={DirectionsTable} />
      </section>

      <section aria-labelledby="set-pieces-heading">
        <h3 id="set-pieces-heading">Stałe fragmenty</h3>
        <p className="hint">Kolumny „Strzał” i „Gol” mówią, ile fragmentów się tak skończyło.</p>
        <SetPiecesTable match={match} stats={stats} sides={sides} />
      </section>

      <section aria-labelledby="players-heading">
        <h3 id="players-heading">Zawodnicy</h3>
        <TeamTables match={match} stats={stats} sides={sides} Table={PlayersTable} />
      </section>

      <section aria-labelledby="assists-heading">
        <h3 id="assists-heading">Skąd padały asysty</h3>
        <TeamTables match={match} stats={stats} sides={sides} Table={AssistsTable} />
      </section>

      <Highlights match={match} sides={sides} canSeek={player !== null} onShow={show} />

      <CoachNotes
        notes={match.coachNotes}
        onNotes={(coachNotes) => onChange((current) => ({ ...current, coachNotes }))}
      />
      {children}
    </article>
  )
}

/** The report does not need the time of the video; it must be the same function every time. */
function ignoreSecond() {}

/** Without the hidden team. The own team is first. */
type StatsProps = { match: Match; stats: MatchStats; sides: TeamSide[] }

type TeamTablesProps = StatsProps & { Table: ComponentType<{ team: string; stats: TeamStats }> }

/** The same table for every shown team, side by side. */
function TeamTables({ match, stats, sides, Table }: TeamTablesProps) {
  return (
    <div className="report-pair">
      {sides.map((side) => (
        <Table key={side} team={getTeamName(match, side)} stats={stats.total[side]} />
      ))}
    </div>
  )
}

type ShotMapsProps = {
  match: Match
  sides: TeamSide[]
  shownId: string | null
  onShow: (shot: Shot) => void
  onClearShown: () => void
}

/** The filters change only the maps; the tables always show the whole match. */
function ShotMaps({ match, sides, shownId, onShow, onClearShown }: ShotMapsProps) {
  const [filter, setFilter] = useState(ALL_SHOTS)
  const shots = sortEvents(match.events).filter(
    (event): event is Shot => event.type === 'shot' && sides.includes(event.team),
  )
  const shown = shots.find(({ id }) => id === shownId)
  const visible = shown ? [shown] : filterShots(shots, filter)
  const view = shown
    ? `jeden strzał, ${describeMatchTime(match, shown.seconds)}`
    : describeFilter(filter)

  return (
    <section aria-labelledby="shots-heading">
      <h3 id="shots-heading">Mapa strzałów</h3>
      <p className="hint">
        Każda drużyna atakuje w prawo, w obu połowach. Strzałka prowadzi od podania do gola, a linia
        przerywana od strzału do bramki. Kliknij strzał, aby zobaczyć tylko jego i przewinąć film.
      </p>
      <ShotFilters
        filter={filter}
        onFilter={(changed) => {
          setFilter(changed)
          onClearShown()
        }}
      />
      {view && (
        <p role="status">
          Widok mapy: {view}. Pokazane: {visible.length} z {shots.length}.{' '}
          <button
            type="button"
            className="no-print"
            onClick={() => {
              setFilter(ALL_SHOTS)
              onClearShown()
            }}
          >
            Pokaż wszystkie
          </button>
        </p>
      )}
      <div className="report-pair">
        {sides.map((side) => (
          <ShotMap
            key={side}
            match={match}
            side={side}
            shots={visible.filter(({ team }) => team === side)}
            showsAll={!view}
            onShow={onShow}
          />
        ))}
      </div>
    </section>
  )
}

function Warnings({ match, stats: { total }, sides }: StatsProps) {
  const { score } = match
  // The score stays visible for both teams, so it is always compared for both.
  const isDifferent =
    (score.home !== null && score.home !== total.home.goals) ||
    (score.away !== null && score.away !== total.away.goals)
  const unfilled = sides.reduce((sum, side) => sum + total[side].assists.unfilled, 0)

  return (
    <>
      {isDifferent && (
        <p className="warning" role="note">
          Zapisane gole ({total.home.goals}:{total.away.goals}) nie zgadzają się z wynikiem meczu (
          {score.home ?? '?'}:{score.away ?? '?'}). Sprawdź wynik i to, czy zapisane są wszystkie
          gole, także samobójcze.
        </p>
      )}
      {unfilled > 0 && (
        <p className="warning" role="note">
          Gole z nieuzupełnioną asystą: {unfilled}. Uzupełnisz je na ekranie meczu, przyciskiem
          „Popraw” przy golu.
        </p>
      )}
    </>
  )
}

/** Explains why a team may have more goals than shots. */
function OwnGoals({ match, stats: { total }, sides }: StatsProps) {
  const teams = sides.filter((side) => total[side].ownGoalsOfOpponent > 0)
  if (teams.length === 0) return null
  const counts = teams.map(
    (side) => `${getTeamName(match, side)}: ${total[side].ownGoalsOfOpponent}`,
  )
  return <p>W tym gole po samobójach rywala, które nie są strzałami. {counts.join(', ')}.</p>
}

type HighlightsProps = {
  match: Match
  sides: TeamSide[]
  canSeek: boolean
  onShow: (event: MatchEvent) => void
}

function Highlights({ match, sides, canSeek, onShow }: HighlightsProps) {
  const events = getHighlights(match.events).filter(({ team }) => sides.includes(team))
  return (
    <section
      className="report-events"
      aria-labelledby="highlights-heading"
      onClick={releaseFocusAfterMouseClick}
    >
      <h3 id="highlights-heading">Najważniejsze akcje</h3>
      <p className="hint no-print">
        {events.length === 0
          ? 'Nie ma goli ani akcji oznaczonych gwiazdką na liście w ekranie meczu.'
          : 'Gole i akcje oznaczone gwiazdką. Kliknij akcję, aby przewinąć film.'}
      </p>
      {events.length === 0 && <p className="print-only">Brak.</p>}
      <ul className="highlights">
        {events.map((event) => {
          const text = `${describeMatchTime(match, event.seconds)} · ${describeAction(match, event)}`
          return (
            <li key={event.id}>
              <button
                type="button"
                className="event-show no-print"
                disabled={!canSeek}
                onClick={() => onShow(event)}
              >
                {text}
              </button>
              {/* Buttons are for the screen; on paper the same text looks like the rest. */}
              <span className="print-only">{text}</span>
              {match.video && (
                <a
                  href={formatYouTubeLink({ ...match.video, startSeconds: event.seconds })}
                  target="_blank"
                  rel="noreferrer"
                >
                  YouTube {formatTime(event.seconds)}
                </a>
              )}
              {event.note && <p className="event-note">{event.note}</p>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function CoachNotes({ notes, onNotes }: { notes: string; onNotes: (notes: string) => void }) {
  const id = useId()
  return (
    // Without notes the heading would be printed above an empty place.
    <section className={notes.trim() ? undefined : 'no-print'}>
      <h3>
        <label htmlFor={id}>Wnioski trenera</label>
      </h3>
      <textarea
        id={id}
        className="coach-notes no-print"
        rows={6}
        value={notes}
        onChange={(event) => onNotes(event.target.value)}
      />
      {/* A printed text field would cut a longer text. */}
      <p className="print-only printed-notes">{notes}</p>
    </section>
  )
}
