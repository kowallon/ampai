import { parseTime } from '../player/time'
import { parseYouTubeLink, type VideoLink } from '../player/youtubeLink'
import type { Player } from './match'

/** What the coach typed is either a value that can be saved or a message explaining the problem. */
export type Parsed<Value> = { value: Value } | { error: string }

export function parseText(text: string): Parsed<string> {
  return { value: text.trim() }
}

export function parseVideo(text: string): Parsed<VideoLink | null> {
  if (text.trim() === '') return { value: null }
  const link = parseYouTubeLink(text)
  return link
    ? { value: link }
    : { error: 'To nie jest link do filmu na YouTube. Skopiuj adres filmu i wklej go ponownie.' }
}

/** A date field gives an empty text until the whole date is correct. */
export function parseDate(text: string): Parsed<string> {
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? { value: text } : { error: 'Podaj pełną datę meczu.' }
}

/** An empty time means "not marked yet". */
export function parseOptionalTime(text: string): Parsed<number | null> {
  if (text.trim() === '') return { value: null }
  const seconds = parseTime(text)
  return seconds === null
    ? { error: 'Wpisz czas w postaci 16:41 albo 1:05:30.' }
    : { value: seconds }
}

/** An empty score means "not known yet", which is different from 0. */
export function parseGoals(text: string): Parsed<number | null> {
  const trimmed = text.trim()
  if (trimmed === '') return { value: null }
  return /^\d{1,2}$/.test(trimmed)
    ? { value: Number(trimmed) }
    : { error: 'Wpisz liczbę goli od 0 do 99 albo zostaw puste pole.' }
}

export function parseHalfMinutes(text: string): Parsed<number> {
  const minutes = /^\d{1,3}$/.test(text.trim()) ? Number(text) : 0
  return minutes > 0
    ? { value: minutes }
    : { error: 'Wpisz pełne minuty, więcej niż 0, np. 20 albo 25.' }
}

export function parseMeters(text: string): Parsed<number> {
  const trimmed = text.trim()
  const meters = /^\d{1,3}([.,]\d{1,2})?$/.test(trimmed) ? Number(trimmed.replace(',', '.')) : 0
  return meters > 0 ? { value: meters } : { error: 'Wpisz metry, więcej niż 0, np. 60 albo 57,5.' }
}

/** Reads "1, 7, 10". Players who stay on the list keep their position. */
export function parsePlayers(text: string, current: Player[]): Parsed<Player[]> {
  const players: Player[] = []
  for (const part of text.split(/[\s,;]+/).filter(Boolean)) {
    const number = /^\d{1,2}$/.test(part) ? Number(part) : 0
    if (number === 0) return { error: `„${part}” nie jest numerem od 1 do 99.` }
    if (players.some((player) => player.number === number)) {
      return { error: `Numer ${number} powtarza się w tej drużynie.` }
    }
    players.push(current.find((player) => player.number === number) ?? { number, position: null })
  }
  return { value: players }
}

export function formatPlayers(players: Player[]): string {
  return players.map((player) => player.number).join(', ')
}

export function formatNumber(value: number | null): string {
  return value === null ? '' : String(value).replace('.', ',')
}
