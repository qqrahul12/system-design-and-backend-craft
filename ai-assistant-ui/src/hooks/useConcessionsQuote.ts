'use client'

import { concessionsService, type ConcessionCartLine, type ConcessionDiscount } from '@/services'
import { useQuote } from './useQuote'

/** Server price for the cart, including discount and tax. */
export function useConcessionsQuote(items: ConcessionCartLine[], discountType: ConcessionDiscount) {
  const request = items.length > 0 ? { items, discountType } : null
  return useQuote(request && JSON.stringify(request), (signal) => concessionsService.quote(request!, signal))
}
