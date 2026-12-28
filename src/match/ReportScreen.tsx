import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import { formatTime } from '../player/time'
import type { PlayerCommands } from '../player/useYouTubePlayer'
import { VideoPlayer } from '../player/VideoPlayer'
import { formatYouTubeLink } from '../player/youtubeLink'
import type { Match, MatchEvent } from './match'
import { matchAddress } from './matchAddress'
import { getHighlights } from './matchEvents'
import {
  describeAction,
  describeMatchTime,
  formatDate,
  formatMatchTitle,
  getTeamName,
} from './matchLabels'
import { LoadMessage, SaveMessage } from './MatchStatus'
import { AssistsTable, ComparisonTable, PlayersTable, SetPiecesTable } from './ReportTables'
import { ShotMap } from './ShotMap'
import { calculateStats, type MatchStats } from './statistics'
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
  const stats = calculateStats(match)
  const home = getTeamName(match, 'home')
  const away = getTeamName(match, 'away')

  const show = (event: MatchEvent) => {
    player?.seekTo(event.seconds)
    videoRef.current?.scrollIntoView({ block: 'nearest' })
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

      <Warnings match={match} stats={stats} />

      <section aria-labelledby="comparison-heading">
        <h3 id="comparison-heading">Porównanie drużyn</h3>
        <ComparisonTable match={match} stats={stats} />
        <OwnGoals match={match} stats={stats} />
      </section>

      <section aria-labelledby="shots-heading">
        <h3 id="shots-heading">Mapa strzałów</h3>
        <p className="hint">
          Każda drużyna atakuje w prawo, w obu połowach. Strzałka prowadzi od podania do gola.
        </p>
        <div className="report-pair">
          <ShotMap match={match} side="home" />
          <ShotMap match={match} side="away" />
        </div>
      </section>

      <section aria-labelledby="set-pieces-heading">
        <h3 id="set-pieces-heading">Stałe fragmenty</h3>
        <p className="hint">Kolumny „Strzał” i „Gol” mówią, ile fragmentów się tak skończyło.</p>
        <SetPiecesTable match={match} stats={stats} />
      </section>

      <section aria-labelledby="players-heading">
        <h3 id="players-heading">Zawodnicy</h3>
        <div className="report-pair">
          <PlayersTable team={home} stats={stats.total.home} />
          <PlayersTable team={away} stats={stats.total.away} />
        </div>
      </section>

      <section aria-labelledby="assists-heading">
        <h3 id="assists-heading">Skąd padały asysty</h3>
        <div className="report-pair">
          <AssistsTable team={home} stats={stats.total.home} />
          <AssistsTable team={away} stats={stats.total.away} />
        </div>
      </section>

      <Highlights match={match} canSeek={player !== null} onShow={show} />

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

type StatsProps = { match: Match; stats: MatchStats }

function Warnings({ match, stats: { total } }: StatsProps) {
  const { score } = match
  const isDifferent =
    (score.home !== null && score.home !== total.home.goals) ||
    (score.away !== null && score.away !== total.away.goals)
  const unfilled = total.home.assists.unfilled + total.away.assists.unfilled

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
function OwnGoals({ match, stats: { total } }: StatsProps) {
  const teams = (['home', 'away'] as const).filter((side) => total[side].ownGoalsOfOpponent > 0)
  if (teams.length === 0) return null
  const counts = teams.map(
    (side) => `${getTeamName(match, side)}: ${total[side].ownGoalsOfOpponent}`,
  )
  return <p>W tym gole po samobójach rywala, które nie są strzałami. {counts.join(', ')}.</p>
}

type HighlightsProps = {
  match: Match
  canSeek: boolean
  onShow: (event: MatchEvent) => void
}

function Highlights({ match, canSeek, onShow }: HighlightsProps) {
  const events = getHighlights(match.events)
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
