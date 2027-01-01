import { screeningStart, toIsoDate } from '@/lib/screening'

/** Colours only. Which tiers exist, their names, seats and prices come from the server. */
interface SeatTierStyle {
  badge: string
  seat: string
  swatch: string
  text: string
}

const SEAT_TIER_STYLES: Record<string, SeatTierStyle> = {
  VIP_RECLINER: {
    badge: 'text-amber-300 bg-amber-500/10 border-amber-500/30',
    seat: 'bg-amber-950/20 text-amber-300 border border-amber-400/80 hover:bg-amber-900/40 shadow-sm shadow-amber-500/10',
    swatch: 'border-amber-400 bg-amber-500/20',
    text: 'text-amber-300',
  },
  PRIME_RESERVED: {
    badge: 'text-purple-300 bg-purple-500/10 border-purple-500/30',
    seat: 'bg-purple-950/20 text-purple-300 border border-purple-400/70 hover:bg-purple-900/40 shadow-sm shadow-purple-500/10',
    swatch: 'border-purple-400 bg-purple-500/20',
    text: 'text-purple-300',
  },
  ACCESSIBLE: {
    badge: 'text-cyan-300 bg-cyan-500/10 border-cyan-500/30',
    seat: 'bg-cyan-950/20 text-cyan-300 border border-cyan-400/70 hover:bg-cyan-900/40',
    swatch: 'border-cyan-400 bg-cyan-500/20',
    text: 'text-cyan-300',
  },
}

const DEFAULT_TIER_STYLE: SeatTierStyle = {
  badge: 'text-zinc-300 bg-zinc-800 border-zinc-700',
  seat: 'bg-zinc-900 text-zinc-300 border border-zinc-700 hover:border-zinc-500 hover:text-white',
  swatch: 'border-zinc-700 bg-zinc-800',
  text: 'text-zinc-400',
}

export const getSeatTierStyle = (tier: string): SeatTierStyle => SEAT_TIER_STYLES[tier] ?? DEFAULT_TIER_STYLE

export const MOVIE_GENRES = [
  'All',
  'Sci-Fi',
  'Epic',
  'Drama',
  'Action',
  'Romance',
  'Horror',
  'Animation',
] as const

export interface ScreeningDate {
  /** ISO date (YYYY-MM-DD) sent to the API as showDate */
  id: string
  date: string
  dayName: string
}

/** The next five days, or the first five days of a film that has not opened yet. */
export function getScreeningDates(releaseDate?: string, now = new Date()): ScreeningDate[] {
  const opens = screeningStart(releaseDate ?? '', '12:00 AM')
  const firstDay = opens && opens > now ? opens : now
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return Array.from({ length: 5 }, (_, offset) => {
    const d = new Date(firstDay.getFullYear(), firstDay.getMonth(), firstDay.getDate() + offset)
    return { id: toIsoDate(d), date: `${months[d.getMonth()]} ${d.getDate()}`, dayName: days[d.getDay()] }
  })
}
