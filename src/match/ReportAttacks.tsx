import { useState } from 'react'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import { formatTime } from '../player/time'
import { formatYouTubeLink } from '../player/youtubeLink'
import { AttackLegend, AttackPath } from './AttackDrawing'
import {
  filterAttacks,
  findShotOfAttack,
  getMissingParts,
  getReportAttacks,
  type AttackFilter,
} from './attacks'
import { getDrawnSteps } from './attackSteps'
import { Choices } from './Choices'
import type { Attack, Match, TeamSide } from './match'
import {
  ATTACK_FILTER_LABELS,
  describeAttackDetails,
  describeMatchTime,
  describeStep,
  SHOT_RESULT_LABELS,
  toOptions,
} from './matchLabels'
import { PitchDrawing } from './PitchDrawing'
import { ReportSection, type SectionState } from './ReportSection'
import { getAimPosition } from './shotAim'

type ReportAttacksProps = {
  section: SectionState
  match: Match
  sides: TeamSide[]
  canSeek: boolean
  onSeek: (seconds: number) => void
}

/**
 * Key actions with their drawings. Steps are never counted here, because the coach
 * describes only chosen actions and such numbers would be misleading.
 */
export function ReportAttacks({ section, match, sides, canSeek, onSeek }: ReportAttacksProps) {
  const [filter, setFilter] = useState<AttackFilter>('all')
  const [printsMaps, setPrintsMaps] = useState(false)
  const attacks = getReportAttacks(match.attacks, sides)
  const visible = filterAttacks(match.events, attacks, filter)
  const unfinished = match.attacks.filter(
    (attack) =>
      getMissingParts(attack).length > 0 && (!attack.team || sides.includes(attack.team)),
  ).length
  const mapClass = printsMaps ? '' : 'no-print'

  return (
    <ReportSection
      section={section}
      title="Kluczowe akcje"
      className="report-events"
      onClick={releaseFocusAfterMouseClick}
    >
      <p className="hint no-print">
        {attacks.length === 0
          ? 'Nie ma dokończonych akcji. Zaznaczysz je na ekranie meczu klawiszem A.'
          : 'Przykłady wybrane przez trenera, a nie wszystkie ataki. Każda drużyna atakuje w prawo. Kliknij akcję, aby przewinąć film do jej początku.'}
      </p>
      {unfinished > 0 && (
        <p className="hint no-print">
          Niedokończone akcje, których tu nie ma: {unfinished}. Uzupełnisz je na ekranie meczu.
        </p>
      )}
      {attacks.length === 0 && <p className="print-only">Brak.</p>}
      {attacks.length > 0 && (
        <>
          <div className="no-print">
            <Choices
              label="Efekt akcji"
              options={toOptions(ATTACK_FILTER_LABELS)}
              chosen={filter}
              onChoose={setFilter}
            />
            <label className="checkbox">
              <input
                type="checkbox"
                checked={printsMaps}
                onChange={(event) => setPrintsMaps(event.target.checked)}
              />
              Drukuj mapy akcji
            </label>
          </div>
          {/* Stays on paper, so nobody takes a part of the list for the whole. */}
          {filter !== 'all' && (
            <p role="status">
              Efekt akcji: {ATTACK_FILTER_LABELS[filter]}. Pokazane: {visible.length} z{' '}
              {attacks.length}.
            </p>
          )}
          {visible.length > 0 && (
            <AttackLegend
              className={mapClass}
              steps={visible.flatMap(({ steps }) => steps)}
              shotResults={visible.flatMap(
                (attack) => findShotOfAttack(match.events, attack)?.result ?? [],
              )}
            />
          )}
          <ul className="attack-cards">
            {visible.map((attack) => (
              <AttackCard
                key={attack.id}
                match={match}
                attack={attack}
                mapClass={mapClass}
                onSeek={canSeek ? onSeek : null}
              />
            ))}
          </ul>
        </>
      )}
    </ReportSection>
  )
}

type AttackCardProps = {
  match: Match
  attack: Attack
  mapClass: string
  /** Null until the video is ready. */
  onSeek: ((seconds: number) => void) | null
}

function AttackCard({ match, attack, mapClass, onSeek }: AttackCardProps) {
  const { startSeconds, startPosition, steps, note } = attack
  const text = `${describeMatchTime(match, startSeconds)} · ${describeAttackDetails(match, attack)}`
  const shot = findShotOfAttack(match.events, attack)
  const path = [
    'początek',
    ...getDrawnSteps(attack).map(({ number }, index) => describeStep(steps[index]!, number)),
    ...(shot ? [`strzał: ${SHOT_RESULT_LABELS[shot.result]}`] : []),
  ]

  return (
    <li>
      <button
        type="button"
        className="event-show no-print"
        disabled={!onSeek}
        onClick={() => onSeek?.(startSeconds)}
      >
        {text}
      </button>
      <span className="print-only">{text}</span>
      {match.video && (
        <a
          href={formatYouTubeLink({ ...match.video, startSeconds })}
          target="_blank"
          rel="noreferrer"
        >
          YouTube {formatTime(startSeconds)}
        </a>
      )}
      {note && <p className="event-note">{note}</p>}
      {/* Drawn exactly as saved, so the team attacks right in both halves. */}
      <div className={mapClass}>
        <PitchDrawing size={match.pitch} label={`Przebieg akcji: ${path.join('; ')}`}>
          <AttackPath
            size={match.pitch}
            startPosition={startPosition}
            steps={steps}
            shot={
              shot && {
                position: shot.position,
                aim: shot.aim === null ? null : getAimPosition(shot.aim, match.pitch),
                result: shot.result,
              }
            }
          />
        </PitchDrawing>
      </div>
    </li>
  )
}
