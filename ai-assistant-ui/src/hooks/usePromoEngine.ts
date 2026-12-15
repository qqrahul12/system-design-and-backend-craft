'use client'

import { useState, useEffect, useCallback } from 'react'
import { promoService, type PromoDefinition, type PromoEvaluationResult } from '@/services'

/**
 * Headless Custom Hook for AST Promo Evaluation & Stacking Resolution.
 * Fetches active promotions dynamically from PostgreSQL SSOT (zero hardcoded promos).
 */
export function usePromoEngine(movieFormat: string, seatCount: number, subtotal: number, userRole?: string) {
  const [activePromos, setActivePromos] = useState<PromoDefinition[]>([])
  const [promoCodeInput, setPromoCodeInput] = useState('')
  const [evaluation, setEvaluation] = useState<PromoEvaluationResult | null>(null)
  const [isEvaluating, setIsEvaluating] = useState(false)
  const [promoError, setPromoError] = useState<string | null>(null)

  useEffect(() => {
    promoService
      .getActivePromos()
      .then((list) => {
        if (Array.isArray(list)) setActivePromos(list)
      })
      .catch(() => {})
  }, [])

  // Re-evaluate automatically when seatCount/format/subtotal changes while a promo is applied
  const evaluateCode = useCallback(
    async (codeOverride?: string) => {
      if (seatCount === 0 || subtotal <= 0) {
        setEvaluation(null)
        setPromoError(null)
        return null
      }
      const codeToUse = (codeOverride !== undefined ? codeOverride : promoCodeInput).trim()
      setIsEvaluating(true)
      setPromoError(null)
      try {
        const res = await promoService.evaluatePromos({
          movieFormat,
          seatCount,
          subtotal,
          promoCode: codeToUse || undefined,
          userRole,
        })
        setEvaluation(res)
        if (!res.valid && codeToUse) {
          setPromoError(res.rejectedReasons?.[0] || `Promo "${codeToUse}" did not match AST conditions`)
        }
        return res
      } catch (err: any) {
        setPromoError(err?.message || 'Promo evaluation failed')
        return null
      } finally {
        setIsEvaluating(false)
      }
    },
    [movieFormat, seatCount, subtotal, promoCodeInput, userRole]
  )

  useEffect(() => {
    if (seatCount === 0 || subtotal <= 0) {
      setEvaluation(null)
      setPromoError(null)
      return
    }
    if (evaluation && promoCodeInput.trim()) {
      evaluateCode(promoCodeInput)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movieFormat, seatCount, subtotal])

  const clearPromo = useCallback(() => {
    setPromoCodeInput('')
    setEvaluation(null)
    setPromoError(null)
  }, [])

  return {
    activePromos,
    promoCodeInput,
    setPromoCodeInput,
    evaluation,
    isEvaluating,
    promoError,
    evaluateCode,
    clearPromo,
  }
}
