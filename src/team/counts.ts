/** Polish needs three forms: 1 mecz, 2 mecze, 5 meczów. */
export type CountForms = [one: string, few: string, many: string]

export const MATCH_FORMS: CountForms = ['mecz', 'mecze', 'meczów']

export function formatCount(count: number, [one, few, many]: CountForms): string {
  if (count === 1) return `1 ${one}`
  const isTeen = count % 100 >= 12 && count % 100 <= 14
  const isFew = count % 10 >= 2 && count % 10 <= 4 && !isTeen
  return `${count} ${isFew ? few : many}`
}
