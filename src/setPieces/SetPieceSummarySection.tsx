import type { Match } from '../match/match'
import { releaseFocusAfterMouseClick } from '../player/releaseFocus'
import { CommonMap } from './CommonMap'
import type { RivalSetPiece } from './rival'
import {
  describeBasis,
  ENDING_LABELS,
  KIND_LABELS,
  POST_LABELS,
  RIVAL_SHOT_LABELS,
} from './rivalLabels'
import { summarizeSetPieces, type Shooter } from './setPieceSummary'

const MISSING_LABEL = 'Brak odpowiedzi'

type SetPieceSummarySectionProps = {
  /** Set pieces that fit the filters. */
  setPieces: RivalSetPiece[]
  /** The size of the common map. */
  size: Match['pitch']
  hasOtherSizes: boolean
  /** Says from which match and minute a mark on the map is. */
  describe: (setPiece: RivalSetPiece) => string
  onShow: (setPiece: RivalSetPiece) => void
}

export function SetPieceSummarySection({
  setPieces,
  size,
  hasOtherSizes,
  describe,
  onShow,
}: SetPieceSummarySectionProps) {
  const { kinds, posts, endings, goals, shooters, matches } = summarizeSetPieces(setPieces)
  return (
    <section
      className="card"
      aria-labelledby="set-piece-summary-heading"
      onClick={releaseFocusAfterMouseClick}
    >
      <h3 id="set-piece-summary-heading">Zestawienie</h3>
      <p>Podstawa: {describeBasis(setPieces)}.</p>
      {setPieces.length > 0 && (
        <>
          <p className="hint">Kilka fragmentów to sygnał, a nie pewny schemat.</p>
          <div className="set-piece-summary">
            <div className="tallies">
              <CountTable
                title="Rodzaj"
                rows={[
                  [KIND_LABELS.corner, kinds.counts.corner],
                  [KIND_LABELS['free-kick'], kinds.counts['free-kick']],
                  [KIND_LABELS['kick-in'], kinds.counts['kick-in']],
                  [MISSING_LABEL, kinds.missing],
                ]}
              />
              <CountTable
                title="Słupek"
                rows={[
                  [POST_LABELS.near, posts.counts.near],
                  [POST_LABELS.far, posts.counts.far],
                  [MISSING_LABEL, posts.missing],
                ]}
              />
              <CountTable
                title="Zakończenie"
                rows={[
                  [ENDING_LABELS.shot, endings.counts.shot],
                  [RIVAL_SHOT_LABELS['own-goal'], endings.counts['own-goal']],
                  [ENDING_LABELS.kept, endings.counts.kept],
                  [ENDING_LABELS.lost, endings.counts.lost],
                  [MISSING_LABEL, endings.missing],
                ]}
              />
              <CountTable title="Gole" rows={[['Razem z samobójami', goals]]} />
              {shooters.length > 0 && <ShooterTable shooters={shooters} />}
              {shooters.length > 0 && matches > 1 && (
                <p className="hint">Ten sam numer w innym meczu może mieć inna osoba.</p>
              )}
            </div>
            <div>
              <CommonMap setPieces={setPieces} size={size} describe={describe} onShow={onShow} />
              {hasOtherSizes && (
                <p className="hint">
                  Boiska w tych meczach mają różne wymiary. Wspólna mapa ma wymiary z najnowszego
                  meczu, a miejsca są przeliczone proporcjonalnie.
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  )
}

function CountTable({ title, rows }: { title: string; rows: [label: string, count: number][] }) {
  return (
    <table>
      <caption>{title}</caption>
      <tbody>
        {rows.map(([label, count]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>{count}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function ShooterTable({ shooters }: { shooters: Shooter[] }) {
  return (
    <table>
      <caption>Kto strzelał</caption>
      <thead>
        <tr>
          <th scope="col">Numer</th>
          <th scope="col">Strzały</th>
          <th scope="col">Gole</th>
        </tr>
      </thead>
      <tbody>
        {shooters.map(({ number, shots, goals }) => (
          <tr key={number}>
            <th scope="row">{number ?? 'Nieznany'}</th>
            <td>{shots}</td>
            <td>{goals}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
