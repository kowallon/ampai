import { afterEach, expect, test, vi } from 'vitest'
import { createMatch } from '../match/match'
import { canSaveMatches, listMatches, saveMatch } from '../match/matchStore'
import { deleteRival, listRivals, loadRival, saveRival } from './rivalStore'
import { sampleRival } from './sampleRival'

afterEach(() => {
  vi.restoreAllMocks()
})

test('odczytany rywal jest taki sam jak zapisany', async () => {
  await saveRival(sampleRival())

  expect(await loadRival('rywal-1')).toEqual(sampleRival())
  expect(await listRivals()).toEqual([sampleRival()])
})

test('nieznany rywal nie jest błędem', async () => {
  expect(await loadRival('nie-ma')).toBeUndefined()
})

test('usuwa tylko wskazanego rywala', async () => {
  await saveRival(sampleRival('a', 'Żółci'))
  await saveRival(sampleRival('b', 'Czerwoni'))
  await deleteRival('a')

  expect((await listRivals()).map(({ id }) => id)).toEqual(['b'])
})

test('zapis i usunięcie rywala nie zmieniają meczów, nawet z tym samym id', async () => {
  const match = createMatch('rywal-1', '2026-12-28')
  await saveMatch(match)
  await saveRival(sampleRival())
  await deleteRival('rywal-1')

  expect(await listMatches()).toEqual([match])
  expect(await canSaveMatches()).toBe(true)
})

test('nieudany zapis zgłasza błąd i zostawia poprzednią wersję', async () => {
  await saveRival(sampleRival())
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
    throw new DOMException('Brak miejsca', 'QuotaExceededError')
  })

  await expect(saveRival({ ...sampleRival(), notes: '' })).rejects.toThrow('Brak miejsca')
  expect(await loadRival('rywal-1')).toEqual(sampleRival())
})
