import { useRef, useState } from 'react'
import { getAssistCarry } from '../match/assistHints'
import { AttackLegend } from '../match/AttackDrawing'
import { findShotOfAttack, matchesAttackFilter, type AttackFilter } from '../match/attacks'
import { Choices } from '../match/Choices'
import type { Match, PitchPosition } from '../match/match'
import { ATTACK_FILTER_LABELS, describeAction, toOptions } from '../match/matchLabels'
import { AttackCard } from '../match/ReportAttacks'
import { ALL_SHOTS, matchesShotFilter } from '../match/shotFilter'
import { describeFilter, ShotFilters } from '../match/ShotFilters'
import { ShotMap } from '../match/ShotMap'
import { getTeamKey, getTeamNames } from '../match/teamNames'
import type { UnsavedMatchRef } from '../match/useSavedMatch'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import { AttackStartMap } from './AttackStartMap'
import { formatCount, MATCH_FORMS } from './counts'
import { Heatmap, HeatmapLegend, MIN_HEATMAP_EVENTS } from './Heatmap'
import {
  ALL_RIVALS,
  chooseRival,
  findTeamMatches,
  getRivals,
  getTeamAttacks,
  getTeamShots,
  type Perspective,
  type TeamAttack,
  type TeamMatch,
  type TeamShot,
} from './teamData'
import { describeMatch, describeMoment } from './teamLabels'
import { TeamVideo, type Moment } from './TeamVideo'
import { useMatches } from './useMatches'

type TeamScreenProps = {
  /** From the address, so it may have another spelling than in the matches. */
  name: string
  unsavedRef: UnsavedMatchRef
}

export function TeamScreen({ name, unsavedRef }: TeamScreenProps) {
  const { matches, hasFailed } = useMatches(unsavedRef)
  const { played, skipped } = findTeamMatches(matches ?? [], name)
  const savedName = getTeamNames(matches ?? []).find((team) => getTeamKey(team) === getTeamKey(name))

  return (
    <>
      <a href="#">← Lista meczów</a>
      <h2>{savedName ?? name}</h2>
      {hasFailed && (
        <p className="error" role="alert">
          Nie udało się odczytać zapisanych meczów. Odśwież stronę i spróbuj ponownie.
        </p>
      )}
      {!matches && !hasFailed && <p role="status">Otwieranie meczów…</p>}
      {matches && !savedName && (
        <p className="error" role="alert">
          W tej przeglądarce nie ma meczu tej drużyny. Mecz mógł zostać usunięty albo drużyna ma
          teraz inną nazwę.
        </p>
      )}
      {skipped > 0 && (
        <p className="warning" role="note">
          Pominięte mecze, w których obie drużyny nazywają się tak samo: {skipped}. Popraw nazwę na
          ekranie meczu.
        </p>
      )}
      {savedName && played.length > 0 && <TeamMaps name={savedName} played={played} />}
    </>
  )
}

function TeamMaps({ name, played }: { name: string; played: TeamMatch[] }) {
  const videoRef = useRef<HTMLDivElement>(null)
  const [rivalKey, setRivalKey] = useState(ALL_RIVALS)
  const [perspective, setPerspective] = useState<Perspective>('team')
  const [shownShotKey, setShownShotKey] = useState<string | null>(null)
  const [shownAttackKey, setShownAttackKey] = useState<string | null>(null)
  const [moment, setMoment] = useState<Moment | null>(null)

  const chosen = chooseRival(played, rivalKey)
  // The newest match of the team, so the map does not change its shape with the rival.
  const size = played[0]!.match.pitch
  const title = perspective === 'team' ? name : `Rywale przeciw: ${name}`
  const shared = { title, size, matchCount: chosen.length }

  const showMoment = (match: Match, seconds: number) => {
    setMoment({ match, seconds })
    videoRef.current?.scrollIntoView({ block: 'nearest' })
  }
  /** The video stays, because the coach may still be watching it. */
  const clearShown = () => {
    setShownShotKey(null)
    setShownAttackKey(null)
  }

  return (
    <>
      <div className="card filters" onClick={releaseFocusAfterMouseClick}>
        <Choices
          label="Rywal"
          options={[
            [ALL_RIVALS, 'Wszyscy'],
            ...getRivals(played).map(({ key, name: rival }): [string, string] => [key, rival]),
          ]}
          chosen={rivalKey}
          onChoose={(key) => {
            setRivalKey(key)
            clearShown()
          }}
        />
        <Choices
          label="Czyje akcje"
          options={[
            ['team', 'Akcje drużyny'],
            ['rivals', 'Akcje rywali przeciw niej'],
          ]}
          chosen={perspective}
          onChoose={(value) => {
            setPerspective(value)
            clearShown()
          }}
        />
        <p className="hint">
          Atak zawsze w prawo, w obu połowach. Mapy obejmują też mecze z niedokończoną analizą.
        </p>
      </div>

      <div className="workspace team-workspace">
        <div className="team-video" ref={videoRef}>
          <TeamVideo moment={moment} />
        </div>
        <div>
          <TeamShots
            {...shared}
            shots={getTeamShots(chosen, perspective)}
            shownKey={shownShotKey}
            onShown={setShownShotKey}
            onMoment={showMoment}
          />
          <TeamAttacks
            {...shared}
            attacks={getTeamAttacks(chosen, perspective)}
            shownKey={shownAttackKey}
            onShown={setShownAttackKey}
            onMoment={showMoment}
          />
          {chosen.some(({ match }) => !hasSize(match, size)) && (
            <p className="hint">
              Boiska w tych meczach mają różne wymiary. Wspólne mapy pokazują boisko{' '}
              {formatMeters(size.lengthMeters)} × {formatMeters(size.widthMeters)} m z najnowszego
              meczu drużyny, a miejsca są przeliczone proporcjonalnie.
            </p>
          )}
        </div>
      </div>
    </>
  )
}

type SharedProps = {
  title: string
  size: Match['pitch']
  matchCount: number
  shownKey: string | null
  onShown: (key: string | null) => void
  onMoment: (match: Match, seconds: number) => void
}

function TeamShots({
  title,
  size,
  matchCount,
  shots,
  shownKey,
  onShown,
  onMoment,
}: SharedProps & { shots: TeamShot[] }) {
  const [filter, setFilter] = useState(ALL_SHOTS)
  const matching = shots.filter(({ shot }) => matchesShotFilter(shot, filter))
  const shown = matching.find(({ key }) => key === shownKey)
  // An own goal is not a shot, so it stays only as a point.
  const places = matching
    .filter(({ shot }) => shot.result !== 'own-goal')
    .map(({ shot }) => shot.position)
  const [view, setView] = useState<MapView>('points')
  const heatmap = getHeatmap(view, places, size, 'strzałów')
  // The stain needs all its points, so there the chosen shot is only marked.
  const visible = shown && !heatmap ? [shown] : matching
  const ownGoals = visible.filter(({ shot }) => shot.result === 'own-goal').length
  const conditions = describeFilter(filter)

  return (
    <section className="card" aria-labelledby="team-shots" onClick={releaseFocusAfterMouseClick}>
      <h3 id="team-shots">Mapa strzałów</h3>
      <ShotFilters
        filter={filter}
        onFilter={(changed) => {
          setFilter(changed)
          onShown(null)
        }}
      />
      <p role="status">
        {formatCount(matchCount, MATCH_FORMS)}, pokazane {visible.length} z {shots.length}{' '}
        {shots.length === 1 ? 'strzału' : 'strzałów'}
        {ownGoals > 0 && `, w tym samobóje rywala: ${ownGoals}`}.
        {conditions && ` Filtry: ${conditions}.`}
        {shown && ` Wybrany strzał: ${describeMoment(shown.match, shown.shot.seconds)}.`}{' '}
        {(shown || conditions) && (
          <button
            type="button"
            onClick={() => {
              setFilter(ALL_SHOTS)
              onShown(null)
            }}
          >
            Pokaż wszystkie
          </button>
        )}
      </p>
      <MapViewChoice view={view} onView={setView} count={places.length} what="strzałów" />
      <ShotMap
        team={title}
        size={size}
        shots={visible.map((item) => ({
          ...item,
          carry: getAssistCarry(item.match, item.shot),
          title: `${describeMoment(item.match, item.shot.seconds)} · ${describeAction(item.match, item.shot)}`,
        }))}
        showsAll={!shown && !conditions}
        background={heatmap}
        chosenKey={heatmap ? (shown?.key ?? null) : undefined}
        onShow={({ key, match, shot }) => {
          onShown(key)
          onMoment(match, shot.seconds)
        }}
      />
    </section>
  )
}

function TeamAttacks({
  title,
  size,
  matchCount,
  attacks,
  shownKey,
  onShown,
  onMoment,
}: SharedProps & { attacks: TeamAttack[] }) {
  const [filter, setFilter] = useState<AttackFilter>('all')
  const [view, setView] = useState<MapView>('points')
  const visible = attacks.filter(({ match, attack }) =>
    matchesAttackFilter(match.events, attack, filter),
  )
  const shown = visible.find(({ key }) => key === shownKey)
  const places = visible.flatMap(({ attack }) => attack.startPosition ?? [])
  const show = ({ key, match, attack }: TeamAttack) => {
    onShown(key)
    onMoment(match, attack.startSeconds)
  }

  return (
    <section className="card" aria-labelledby="team-attacks" onClick={releaseFocusAfterMouseClick}>
      <h3 id="team-attacks">Kluczowe akcje</h3>
      <p className="hint">
        Tylko dokończone akcje, które wybrał trener, a nie wszystkie ataki. Kliknij początek na
        mapie albo akcję na liście, aby zobaczyć jej przebieg i film.
      </p>
      <div className="filters">
        <Choices
          label="Efekt akcji"
          options={toOptions(ATTACK_FILTER_LABELS)}
          chosen={filter}
          onChoose={(value) => {
            setFilter(value)
            onShown(null)
          }}
        />
      </div>
      <p role="status">
        {formatCount(matchCount, MATCH_FORMS)}, pokazane {visible.length} z {attacks.length}{' '}
        akcji.
        {shown && ` Przebieg: ${describeMoment(shown.match, shown.attack.startSeconds)}.`}{' '}
        {shown && (
          <button type="button" onClick={() => onShown(null)}>
            Ukryj przebieg
          </button>
        )}
      </p>
      <MapViewChoice view={view} onView={setView} count={places.length} what="akcji" />
      <AttackStartMap
        title={title}
        size={size}
        attacks={visible}
        shown={shown}
        onShow={show}
        background={getHeatmap(view, places, size, 'początków akcji')}
      />
      {visible.length === 0 ? (
        <p>{attacks.length === 0 ? 'Brak kluczowych akcji.' : 'Brak akcji w tym widoku.'}</p>
      ) : (
        <AttackLegend
          steps={visible.flatMap(({ attack }) => attack.steps)}
          shotResults={visible.flatMap(
            ({ match, attack }) => findShotOfAttack(match.events, attack)?.result ?? [],
          )}
        />
      )}
      <ul className="attack-cards">
        {visible.map((item) => (
          <AttackCard
            key={item.key}
            match={item.match}
            attack={item.attack}
            matchTitle={describeMatch(item.match)}
            isShown={item === shown}
            onShow={() => show(item)}
          />
        ))}
      </ul>
    </section>
  )
}

type MapView = 'points' | 'heatmap'

/** Null when the coach wants only points, or when there are too few events. */
function getHeatmap(view: MapView, places: PitchPosition[], size: Match['pitch'], what: string) {
  if (view === 'points' || places.length < MIN_HEATMAP_EVENTS) return null
  return {
    drawing: <Heatmap places={places} size={size} />,
    description: `Heatmapa, liczba ${what}: ${places.length}`,
  }
}

type MapViewChoiceProps = {
  view: MapView
  onView: (view: MapView) => void
  count: number
  /** "strzałów" or "akcji" */
  what: string
}

function MapViewChoice({ view, onView, count, what }: MapViewChoiceProps) {
  return (
    <div className="map-view">
      <Choices
        label="Widok mapy"
        options={[
          ['points', 'Punkty'],
          ['heatmap', 'Heatmapa'],
        ]}
        chosen={view}
        onChoose={onView}
      />
      {view === 'heatmap' &&
        (count < MIN_HEATMAP_EVENTS ? (
          <p role="note">
            Za mało {what} na heatmapę: {count}, a potrzeba co najmniej {MIN_HEATMAP_EVENTS}. Mapa
            pokazuje same punkty.
          </p>
        ) : (
          <>
            <HeatmapLegend />
            <p className="hint">
              Najciemniejsze miejsce to najwięcej {what} w tym widoku, dlatego nie porównuj odcieni
              z dwóch różnych widoków. Liczba {what}: {count}. Mała liczba to sygnał, a nie pewny
              wzorzec.
            </p>
          </>
        ))}
    </div>
  )
}

function hasSize({ pitch }: Match, size: Match['pitch']): boolean {
  return pitch.lengthMeters === size.lengthMeters && pitch.widthMeters === size.widthMeters
}

function formatMeters(value: number): string {
  return String(value).replace('.', ',')
}
