/** Identifies one showing of one movie. Seats, locks and tickets all belong to a screening. */
export interface Screening {
  movieTitle: string
  /** YYYY-MM-DD */
  showDate: string
  showTime: string
  format: string
  cinemaId: string
}

/** Formats a Date as its local calendar day (toISOString would shift it to UTC). */
export function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

const SCREENING_FIELDS: (keyof Screening)[] = ['movieTitle', 'showDate', 'showTime', 'format', 'cinemaId']

const normalise = (value: unknown) => (typeof value === 'string' ? value.trim().toLowerCase() : '')

/** True only when every screening field is present and equal. */
export function isSameScreening(event: Partial<Screening>, screening: Screening | null): boolean {
  if (!screening) return false
  return SCREENING_FIELDS.every((field) => {
    const value = normalise(event[field])
    return value !== '' && value === normalise(screening[field])
  })
}

/** When a showing starts, in local time. Null when the showtime is not written like "7:30 PM". */
export function screeningStart(showDate: string, showTime: string): Date | null {
  const match = showTime.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i)
  const [year, month, day] = showDate.split('-').map(Number)
  if (!match || !year || !month || !day) return null
  const hours = (Number(match[1]) % 12) + (match[3].toUpperCase() === 'PM' ? 12 : 0)
  return new Date(year, month - 1, day, hours, Number(match[2]))
}

/** First showing that has not started yet, looking through the dates in order. */
export function firstUpcomingShowing(showDates: string[], showTimes: string[], now = new Date()) {
  for (const showDate of showDates) {
    const showTime = showTimes.find((time) => {
      const start = screeningStart(showDate, time)
      return start !== null && start > now
    })
    if (showTime) return { showDate, showTime }
  }
  return null
}
