'use client'

import { useCallback, useRef } from 'react'
import { createIdempotencyKey } from '@/lib/idempotencyKey'

/**
 * Idempotency key for a checkout attempt. Retrying the same cart reuses the key, so the backend
 * charges at most once. A changed cart, or renew() after a success, starts a new attempt.
 *
 * @param cart a string that differs whenever the request would differ. Values only known at the
 *   moment of the click, such as a quick top-up amount, can be passed to getKey() instead.
 */
export function useCheckoutKey(cart: string) {
  const current = useRef<{ cart: string; key: string } | null>(null)
  const cartRef = useRef(cart)
  cartRef.current = cart

  const getKey = useCallback((operation = '') => {
    const attempt = `${cartRef.current}|${operation}`
    if (current.current?.cart !== attempt) {
      current.current = { cart: attempt, key: createIdempotencyKey() }
    }
    return current.current.key
  }, [])

  const renew = useCallback(() => {
    current.current = null
  }, [])

  return { getKey, renew }
}
