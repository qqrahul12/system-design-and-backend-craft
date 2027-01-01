import { describe, expect, it } from 'vitest'
import { renderHook } from '@testing-library/react'
import { useCheckoutKey } from '@/hooks/useCheckoutKey'

describe('useCheckoutKey', () => {
  it('reuses the key when the same cart is retried', () => {
    const { result, rerender } = renderHook(({ cart }) => useCheckoutKey(cart), { initialProps: { cart: 'C3|CARD' } })
    const first = result.current.getKey()
    rerender({ cart: 'C3|CARD' })
    expect(first).toBeTruthy()
    expect(result.current.getKey()).toBe(first)
  })

  it('issues a new key when the cart changes', () => {
    const { result, rerender } = renderHook(({ cart }) => useCheckoutKey(cart), { initialProps: { cart: 'C3' } })
    const first = result.current.getKey()
    rerender({ cart: 'C3,C4' })
    expect(result.current.getKey()).not.toBe(first)
  })

  it('issues a new key after a successful checkout of an identical cart', () => {
    const { result } = renderHook(() => useCheckoutKey('C3'))
    const first = result.current.getKey()
    result.current.renew()
    expect(result.current.getKey()).not.toBe(first)
  })
})
