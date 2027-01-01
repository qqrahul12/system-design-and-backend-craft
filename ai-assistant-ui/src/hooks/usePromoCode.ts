'use client'

import { useCallback, useEffect, useState } from 'react'
import { promoService, type PromoDefinition } from '@/services'

/** Promo code entry. The applied code is priced by the server as part of the ticket quote. */
export function usePromoCode() {
  const [activePromos, setActivePromos] = useState<PromoDefinition[]>([])
  const [input, setInput] = useState('')
  const [appliedCode, setAppliedCode] = useState('')

  useEffect(() => {
    promoService
      .getActivePromos()
      .then((list) => {
        if (Array.isArray(list)) setActivePromos(list)
      })
      .catch(() => {
        // The code field still works without the suggestion list
      })
  }, [])

  const apply = useCallback((code: string) => {
    setInput(code)
    setAppliedCode(code.trim())
  }, [])

  const clear = useCallback(() => apply(''), [apply])

  return { activePromos, input, setInput, appliedCode, apply, clear }
}
