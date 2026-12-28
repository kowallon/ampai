import { useState } from 'react'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import { formatTime } from '../player/time'
import type { PlayerCommands } from '../player/useYouTubePlayer'
import { TextField } from './Field'
import {
  formatHalfTimes,
  hasSameTimes,
  readHalfTimes,
  setDirection,
  type HalfTexts,
} from './halfTimes'
import type { Half, Match } from './match'
import { parseOptionalTime } from './matchFields'
import { TEAM_LABELS } from './matchLabels'
import { findTimeProblem } from './matchRules'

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
  const [texts, setTexts] = useState({ 1: formatHalfTimes(first), 2: formatHalfTimes(second) })
  const [problem, setProblem] = useState<string | null>(null)

  const changeTexts = (half: 1 | 2, changes: Partial<HalfTexts>) => {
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
    onChange((current) => ({ ...current, halves }))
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
        onChange((current) => ({
          ...current,
          halves: setDirection(current.halves, half, direction),
        }))
      }
    />
  )

  return (
    <section className="match-form" aria-label="Połowy">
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
  texts: HalfTexts
  player: PlayerCommands | null
  onTexts: (changes: Partial<HalfTexts>) => void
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
  const renderTime = (edge: keyof HalfTexts, label: string, buttonLabel: string) => {
    const parsed = parseOptionalTime(texts[edge])
    return (
      <div className="link-row">
        <TextField
          label={label}
          placeholder="16:41"
          text={texts[edge]}
          error={'error' in parsed ? parsed.error : null}
          onText={(text) => onTexts({ [edge]: text })}
        />
        <button
          type="button"
          disabled={!player}
          onClick={(event) => {
            const seconds = player?.getTime() ?? null
            if (seconds !== null) onTexts({ [edge]: formatTime(seconds) })
            releaseFocusAfterMouseClick(event)
          }}
        >
          {buttonLabel}
        </button>
      </div>
    )
  }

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
      {renderTime('start', 'Początek na nagraniu', 'Ustaw początek')}
      {renderTime('end', 'Koniec na nagraniu', 'Ustaw koniec')}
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
