import type { Match, PitchPosition } from './match'

/**
 * Checks data from a file, which could have been damaged or changed by hand.
 * Returns the same data with a known type, or throws when something is missing or wrong.
 */
export type Reader<Value> = (value: unknown) => Value

function check<Value>(isCorrect: (value: unknown) => value is Value): Reader<Value> {
  return (value) => {
    if (!isCorrect(value)) throw new TypeError('Unexpected value in the file')
    return value
  }
}

export const text = check((value) => typeof value === 'string')
export const flag = check((value) => typeof value === 'boolean')
export const number = check((value): value is number => Number.isFinite(value))
export const positive = check((value): value is number => Number.isFinite(value) && Number(value) > 0)

export function matching(pattern: RegExp): Reader<string> {
  return check((value): value is string => typeof value === 'string' && pattern.test(value))
}

export function constant<const Value>(expected: Value): Reader<Value> {
  return check((value): value is Value => value === expected)
}

/** One of the keys. TypeScript requires all of them, so a new option cannot be forgotten here. */
export function keyOf<Key extends string>(options: Record<Key, unknown>): Reader<Key> {
  return check(
    (value): value is Key => typeof value === 'string' && Object.hasOwn(options, value),
  )
}

export function nullable<Value>(read: Reader<Value>): Reader<Value | null> {
  return (value) => (value === null ? null : read(value))
}

export function list<Item>(read: Reader<Item>): Reader<Item[]> {
  return (value) => check((items): items is unknown[] => Array.isArray(items))(value).map(read)
}

const record = check(
  (value): value is Record<string, unknown> => typeof value === 'object' && value !== null,
)

/** Fields that the app does not know are left out. */
export function object<Value extends object>(fields: {
  [Key in keyof Value]-?: Reader<Value[Key]>
}): Reader<Value> {
  return (value) => {
    const source = record(value)
    const entries = Object.entries<Reader<unknown>>(fields)
    return Object.fromEntries(entries.map(([key, read]) => [key, read(source[key])])) as Value
  }
}

/** Chooses the reader by one field, e.g. by the type of an event. */
export function variant<Tag extends string, Value extends Record<Tag, string>>(
  tag: Tag,
  readers: Record<Value[Tag], Reader<Value>>,
): Reader<Value> {
  const readTag = keyOf<Value[Tag]>(readers)
  return (value) => readers[readTag(record(value)[tag])](value)
}

// The id is also a part of the address of the screen.
export const id = matching(/^[\w-]+$/)
export const date = matching(/^\d{4}-\d{2}-\d{2}$/)
export const place = object<PitchPosition>({ x: number, y: number })
export const source = keyOf<'human' | 'ai'>({ human: true, ai: true })
export const pitchSize = object<Match['pitch']>({ lengthMeters: positive, widthMeters: positive })
export const video = object<NonNullable<Match['video']>>({
  videoId: matching(/^[\w-]{11}$/),
  startSeconds: number,
})
