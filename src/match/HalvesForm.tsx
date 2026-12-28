import { useState } from 'react'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import type { PlayerCommands } from '../player/useYouTubePlayer'
import {
  formatTimes,
  hasSameTimes,
  readHalfTimes,
  setDirection,
  type TimeTexts,
} from './halfTimes'
import type { Half, Match } from './match'
import { changeHalves } from './eventPlaces'
import { TEAM_LABELS } from './matchLabels'
import { findTimeProblem } from './matchRules'
import { TimeFields } from './TimeFields'

type HalvesFormProps = {
  match: Match
  /** Null until the video is ready; times can still be typed then. */
  player: PlayerCommands | null
  onChange: (update: (match: Match) => Match) => void
}

/**
 * All four times are checked together, because one can be correct only after another is changed.
 * Until they fit, they stay in the fields and the match keeps the last correct times.
 */
export function HalvesForm({ match, player, onChange }: HalvesFormProps) {
  const [first, second] = match.halves
  const [texts, setTexts] = useState({ 1: formatTimes(first), 2: formatTimes(second) })
  const [problem, setProblem] = useState<string | null>(null)

  const changeTexts = (half: 1 | 2, changes: Partial<TimeTexts>) => {
    const nextTexts = { ...texts, [half]: { ...texts[half], ...changes } }
    setTexts(nextTexts)

    const halves: Match['halves'] = [
      readHalfTimes(first, nextTexts[1]),
      readHalfTimes(second, nextTexts[2]),
    ]
    const nextProblem = findTimeProblem({ ...match, halves })
    setProblem(nextProblem)
    if (nextProblem) return
    if (hasSameTimes(halves[0], first) && hasSameTimes(halves[1], second)) return
    onChange((current) => changeHalves(current, halves))
  }

  const renderHalf = (half: 1 | 2) => (
    <HalfFields
      name={`${half}. połowa`}
      homeName={match.teams.home.name || TEAM_LABELS.home}
      homeAttacks={match.halves[half - 1]!.homeAttacks}
      texts={texts[half]}
      player={player}
      onTexts={(changes) => changeTexts(half, changes)}
      onDirection={(direction) =>
        onChange((current) =>
          changeHalves(current, setDirection(current.halves, half, direction)),
        )
      }
    />
  )

  return (
    <section className="card match-form" aria-label="Połowy">
      <div className="fields">
        {renderHalf(1)}
        {renderHalf(2)}
      </div>
      {problem && (
        <p className="error" role="alert">
          {problem} Tej zmiany nie zapisano.
        </p>
      )}
    </section>
  )
}

type HalfFieldsProps = {
  name: string
  homeName: string
  homeAttacks: Half['homeAttacks']
  texts: TimeTexts
  player: PlayerCommands | null
  onTexts: (changes: Partial<TimeTexts>) => void
  onDirection: (direction: Half['homeAttacks']) => void
}

function HalfFields({
  name,
  homeName,
  homeAttacks,
  texts,
  player,
  onTexts,
  onDirection,
}: HalfFieldsProps) {
  const renderDirection = (direction: Half['homeAttacks'], label: string) => (
    <button
      type="button"
      aria-pressed={homeAttacks === direction}
      onClick={(event) => {
        onDirection(direction)
        releaseFocusAfterMouseClick(event)
      }}
    >
      {label}
    </button>
  )

  const directionLabel = `Kierunek ataku: ${homeName}`
  return (
    <fieldset>
      <legend>{name}</legend>
      <TimeFields texts={texts} player={player} onTexts={onTexts} />
      <div>
        <div>{directionLabel}</div>
        <div className="toggles" role="group" aria-label={directionLabel}>
          {renderDirection('left', '← W lewo')}
          {renderDirection('right', 'W prawo →')}
        </div>
      </div>
    </fieldset>
  )
}
