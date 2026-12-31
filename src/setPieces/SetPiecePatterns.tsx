import { useState } from 'react'
import { sortRivalMatches, sortSetPieces, type Rival, type RivalSetPiece } from './rival'
import { describeFiltered, describeSetPieceWithMatch } from './rivalLabels'
import {
  ALL_SET_PIECES,
  fitFilter,
  getMatchesToFilter,
  matchesSetPieceFilter,
} from './setPieceFilter'
import { SetPieceFilters } from './SetPieceFilters'
import { SetPieceList } from './SetPieceList'
import { SetPieceSummarySection } from './SetPieceSummarySection'

type SetPiecePatternsProps = {
  rival: Rival
  shownId: string | null
  /** True while a set piece is being described. */
  disabled: boolean
  onShow: (setPiece: RivalSetPiece) => void
  onEdit: (setPiece: RivalSetPiece) => void
  onRemove: (id: string) => void
}

/** Set pieces from all matches of the rival: filters, the summary and the list of small maps. */
export function SetPiecePatterns({ rival, disabled, onShow, ...actions }: SetPiecePatternsProps) {
  const [chosenFilter, setFilter] = useState(ALL_SET_PIECES)
  const filter = fitFilter(chosenFilter, rival)
  const all = sortSetPieces(rival)
  const visible = all.filter((setPiece) => matchesSetPieceFilter(setPiece, filter))
  // The newest match, so the map does not change its shape with the filters.
  const size = sortRivalMatches(rival.matches)[0]?.pitch
  const hasOtherSizes = rival.matches.some(
    ({ id, pitch }) =>
      visible.some(({ matchId }) => matchId === id) &&
      (pitch.lengthMeters !== size?.lengthMeters || pitch.widthMeters !== size.widthMeters),
  )

  return (
    <>
      {/* Hidden during describing, because the form has answers with the same names. */}
      {size && all.length > 0 && !disabled && (
        <>
          <SetPieceFilters
            filter={filter}
            matches={getMatchesToFilter(rival)}
            result={describeFiltered(visible, all.length)}
            onFilter={setFilter}
          />
          <SetPieceSummarySection
            setPieces={visible}
            size={size}
            hasOtherSizes={hasOtherSizes}
            describe={(setPiece) => describeSetPieceWithMatch(setPiece, rival)}
            onShow={onShow}
          />
        </>
      )}
      <SetPieceList
        rival={rival}
        setPieces={visible}
        disabled={disabled}
        onShow={onShow}
        {...actions}
      />
    </>
  )
}
