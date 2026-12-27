/** 1001 -> "16:41", 3930 -> "1:05:30" */
export function formatTime(seconds: number): string {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = String(total % 60).padStart(2, '0')

  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${secs}` : `${minutes}:${secs}`
}

/** Accepts "m:ss" (minutes may exceed 59) and "h:mm:ss". Returns null for anything else. */
export function parseTime(text: string): number | null {
  const match = /^(?:(\d{1,2}):(?=\d{2}:))?(\d{1,3}):(\d{2})$/.exec(text.trim())
  if (!match) return null

  const hours = Number(match[1] ?? 0)
  const minutes = Number(match[2])
  const seconds = Number(match[3])
  if (seconds > 59 || (match[1] !== undefined && minutes > 59)) return null

  return hours * 3600 + minutes * 60 + seconds
}
