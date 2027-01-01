'use client'

import type { Screening } from '@/lib/screening'
import { ticketService } from '@/services'
import { useQuote } from './useQuote'

/** Server price for the selected seats, including any promotion. */
export function useTicketQuote(screening: Screening | null, seats: string[], promoCode: string) {
  const request =
    screening && seats.length > 0 ? { ...screening, seats, ...(promoCode ? { promoCode } : {}) } : null

  return useQuote(request && JSON.stringify(request), (signal) => ticketService.quote(request!, signal))
}
