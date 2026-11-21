export type SeatTier = 'VIP_RECLINER' | 'PRIME_RESERVED' | 'STANDARD' | 'ACCESSIBLE'

export interface TierConfig {
  name: string
  basePrice: number
  description: string
  seats: string[]
  badgeColor: string
  borderColor: string
}

export const SEAT_TIERS: Record<SeatTier, TierConfig> = {
  VIP_RECLINER: {
    name: 'VIP Heated Leather Recliner',
    basePrice: 24.5,
    description: 'Motorized reclining, heated seat, food tray, Dolby Atmos focal center',
    seats: ['C3', 'C4', 'D3', 'D4'],
    badgeColor: 'text-amber-300 bg-amber-500/10 border-amber-500/30',
    borderColor: 'border-amber-400/80',
  },
  PRIME_RESERVED: {
    name: 'Prime Stadium Reserved',
    basePrice: 19.5,
    description: 'Extra legroom, luxury plush rocker, central field of view',
    seats: ['B3', 'B4', 'C2', 'C5', 'D2', 'D5'],
    badgeColor: 'text-purple-300 bg-purple-500/10 border-purple-500/30',
    borderColor: 'border-purple-400/70',
  },
  STANDARD: {
    name: 'Standard Stadium',
    basePrice: 16.0,
    description: 'Ergonomic high-back theater seat with cup holder',
    seats: ['A2', 'A3', 'A4', 'A5', 'B2', 'B5', 'E2', 'E3', 'E4', 'E5'],
    badgeColor: 'text-zinc-300 bg-zinc-800 border-zinc-700',
    borderColor: 'border-zinc-700',
  },
  ACCESSIBLE: {
    name: 'Wheelchair & Companion Bay',
    basePrice: 16.0,
    description: 'Step-free flat entrance bay with companion adjacent seating',
    seats: ['A1', 'A6', 'E1', 'E6'],
    badgeColor: 'text-cyan-300 bg-cyan-500/10 border-cyan-500/30',
    borderColor: 'border-cyan-400/70',
  },
}

export function getSeatTier(seatId: string): SeatTier {
  if (SEAT_TIERS.VIP_RECLINER.seats.includes(seatId)) return 'VIP_RECLINER'
  if (SEAT_TIERS.PRIME_RESERVED.seats.includes(seatId)) return 'PRIME_RESERVED'
  if (SEAT_TIERS.ACCESSIBLE.seats.includes(seatId)) return 'ACCESSIBLE'
  return 'STANDARD'
}

export const AUDITORIUM_LAYOUT = {
  rows: ['A', 'B', 'C', 'D', 'E'] as const,
  colsLeft: [1, 2, 3] as const,
  colsRight: [4, 5, 6] as const,
  totalCapacity: 30,
}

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

export interface TheatricalFormatConfig {
  id: string
  name: string
  badge: string
  sound: string
  resolution: string
  priceMultiplier: number
  badgeStyle: string
}

export const THEATRICAL_FORMATS: Record<string, TheatricalFormatConfig> = {
  IMAX_70MM: {
    id: 'IMAX_70MM',
    name: 'IMAX 70mm Film',
    badge: '1.43:1 DUAL LASER',
    sound: '12-Channel Immersive Audio',
    resolution: '18K Equivalent Native Film',
    priceMultiplier: 1.35,
    badgeStyle: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  IMAX_LASER: {
    id: 'IMAX_LASER',
    name: 'IMAX with Laser',
    badge: 'GT 4K LASER',
    sound: '12-Channel Spatial Atmos',
    resolution: 'Dual 4K Commercial Laser',
    priceMultiplier: 1.25,
    badgeStyle: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
  },
  DOLBY_CINEMA: {
    id: 'DOLBY_CINEMA',
    name: 'Dolby Cinema',
    badge: 'DOLBY VISION + ATMOS',
    sound: '64-Channel Object Audio',
    resolution: 'Dual Christie 4K HDR',
    priceMultiplier: 1.25,
    badgeStyle: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
  },
  STANDARD: {
    id: 'STANDARD',
    name: 'Standard Digital Cinema',
    badge: 'BARCO 4K DIGITAL',
    sound: '7.1 Surround Sound',
    resolution: 'Standard DCI 4K',
    priceMultiplier: 1.0,
    badgeStyle: 'bg-zinc-800 text-zinc-300 border-zinc-700',
  },
}

export function getScreeningDates(numDays = 5) {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const result = []
  const today = new Date()
  for (let i = 0; i < numDays; i++) {
    const d = new Date(today)
    d.setDate(today.getDate() + i)
    const id = i === 0 ? 'today' : i === 1 ? 'tomorrow' : days[d.getDay()].substring(0, 3).toLowerCase()
    const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : days[d.getDay()].substring(0, 3)
    const date = `${months[d.getMonth()]} ${d.getDate()}`
    const dayName = days[d.getDay()]
    result.push({ id, label, date, dayName })
  }
  return result
}
