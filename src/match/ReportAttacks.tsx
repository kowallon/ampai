import { useState } from 'react'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import { formatTime } from '../player/time'
import { formatYouTubeLink } from '../player/youtubeLink'
import { AttackLegend, AttackPath, getPointHandlers, type AttackPart } from './AttackDrawing'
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
  describeAttackShot,
  describeMatchTime,
  describeStepWithPlayer,
  toOptions,
} from './matchLabels'
import { PitchDrawing } from './PitchDrawing'
import { PitchZones, ZONES_MARGIN } from './PitchZones'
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
  const attacks = getReportAttacks(match.attacks, sides)
  const visible = filterAttacks(match.events, attacks, filter)
  const unfinished = match.attacks.filter(
    (attack) =>
      getMissingParts(attack).length > 0 && (!attack.team || sides.includes(attack.team)),
  ).length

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
          : 'Przykłady wybrane przez trenera, a nie wszystkie ataki. Każda drużyna atakuje w prawo. Kliknij akcję, aby przewinąć film do jej początku, a krok na rysunku lub liście, aby go wyróżnić.'}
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
                onShow={canSeek ? () => onSeek(attack.startSeconds) : null}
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
  /** Needed when the cards come from many matches. */
  matchTitle?: string
  /** True when the attack is also shown somewhere else on the screen. */
  isShown?: boolean
  /** Null while there is nothing to show, e.g. until the video is ready. */
  onShow: (() => void) | null
}

/** One key action with its drawing and the list of its steps. */
export function AttackCard({
  match,
  attack,
  matchTitle,
  isShown = false,
  onShow,
}: AttackCardProps) {
  /** Pointed at on the drawing or on the list, and marked on both. */
  const [pointed, setPointed] = useState<AttackPart | null>(null)
  const { startSeconds, startPosition, steps, note } = attack
  const text = `${describeMatchTime(match, startSeconds)} · ${describeAttackDetails(match, attack)}`
  const shot = findShotOfAttack(match.events, attack)
  const parts: { part: AttackPart; label: string }[] = [
    ...getDrawnSteps(attack).map(({ number }, index) => ({
      part: index,
      label: describeStepWithPlayer(steps[index]!, number),
    })),
    ...(shot ? [{ part: 'shot' as const, label: describeAttackShot(shot) }] : []),
  ]

  return (
    <li className={isShown ? 'attack-card-shown' : undefined}>
      {matchTitle && <span className="attack-match">{matchTitle}</span>}
      <button
        type="button"
        className="event-show no-print"
        aria-current={isShown || undefined}
        disabled={!onShow}
        onClick={() => onShow?.()}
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
      <div>
        <PitchDrawing
          size={match.pitch}
          leftMargin={ZONES_MARGIN}
          className="pitch-attack"
          label={
            parts.length > 0
              ? 'Przebieg akcji, opisany na liście pod rysunkiem'
              : 'Przebieg akcji: tylko początek'
          }
        >
          <PitchZones size={match.pitch} />
          <AttackPath
            size={match.pitch}
            startPosition={startPosition}
            steps={steps}
            shot={
              shot && {
                position: shot.position,
                aim: shot.aim === null ? null : getAimPosition(shot.aim, match.pitch),
                result: shot.result,
                playerNumber: shot.playerNumber,
              }
            }
            chosenPart={pointed}
            onPoint={setPointed}
          />
        </PitchDrawing>
        {/* On paper and on a phone there is nothing to hover over. */}
        {parts.length > 0 && (
          <ul className="attack-parts" aria-label="Kroki akcji">
            {parts.map(({ part, label }) => (
              <li
                key={part}
                className={part === pointed ? 'attack-part-chosen' : undefined}
                {...getPointHandlers(part, setPointed)}
              >
                {label}
              </li>
            ))}
          </ul>
        )}
      </div>
    </li>
  )
}
