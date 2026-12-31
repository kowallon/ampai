import { expect, test } from 'vitest'
import { describeBasis, describeFiltered } from './rivalLabels'
import { samplePatternRival } from './sampleRival'
import { summarizeSetPieces } from './setPieceSummary'

const { setPieces } = samplePatternRival()

test('liczby z trzech meczów zgadzają się z ręcznym liczeniem', () => {
  expect(summarizeSetPieces(setPieces)).toEqual({
    setPieces: 8,
    matches: 3,
    kinds: { counts: { corner: 4, 'free-kick': 2, 'kick-in': 1 }, missing: 1 },
    posts: { counts: { near: 3, far: 2 }, missing: 3 },
    endings: { counts: { shot: 4, 'own-goal': 1, kept: 1, lost: 1 }, missing: 1 },
    goals: 3,
    shooters: [
      { number: 7, shots: 2, goals: 1 },
      { number: 9, shots: 1, goals: 1 },
      { number: null, shots: 1, goals: 0 },
    ],
  })
})

test('sam samobój to gol bez strzału i bez strzelca', () => {
  const summary = summarizeSetPieces(setPieces.filter(({ id }) => id === 'p4'))
  expect(summary).toMatchObject({
    goals: 1,
    endings: { counts: { shot: 0, 'own-goal': 1 } },
    shooters: [],
  })
})

test('puste zestawienie ma same zera', () => {
  expect(summarizeSetPieces([])).toMatchObject({ setPieces: 0, matches: 0, goals: 0, shooters: [] })
})

test('opis zawsze podaje podstawę wyniku', () => {
  expect(describeBasis(setPieces)).toBe('8 stałych fragmentów z 3 meczów')
  expect(describeBasis(setPieces.slice(0, 1))).toBe('1 stały fragment z 1 meczu')
  expect(describeBasis([])).toBe('0 stałych fragmentów')
  expect(describeFiltered(setPieces.slice(2, 4), 8)).toBe('Pokazane 2 z 8 stałych fragmentów, z 2 meczów.')
  expect(describeFiltered(setPieces.slice(0, 1), 1)).toBe('Pokazane 1 z 1 stałego fragmentu, z 1 meczu.')
  expect(describeFiltered([], 8)).toBe('Pokazane 0 z 8 stałych fragmentów.')
})
