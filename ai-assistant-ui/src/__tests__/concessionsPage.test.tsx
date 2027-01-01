import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ConcessionsPage from '@/app/concessions/page'

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }))

let calls: { path: string; body: Record<string, unknown>; key: string | null }[]
const callsTo = (suffix: string) => calls.filter((c) => c.path.endsWith(suffix))

beforeEach(() => {
  calls = []
  vi.stubGlobal('EventSource', class { addEventListener() {} close() {} })
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const path = new URL(url, 'http://localhost').pathname
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : {}
    calls.push({ path, body, key: new Headers(init.headers).get('Idempotency-Key') })
    const payload = path.endsWith('/auth/me')
      ? { userId: 'u1', email: 'm@b.co', role: 'CINEMA_MANAGER', isAuthenticated: true, permissions: ['MANAGE_FNB_MENU'] }
      : path.endsWith('/menu')
      ? [{ id: 'pop', name: 'Popcorn', category: 'POPCORN', price: 10, calories: 1, icon: 'x', description: '', inStock: true }]
      : path.endsWith('/quote')
      ? { subtotal: 10, discount: 2, tax: 0.64, total: 8.64 }
      : path.endsWith('/order')
      ? { orderId: 'O1', items: [{ id: 'pop', name: 'Popcorn', quantity: 1, price: 10 }], totalAmount: 8.64, deliverySeat: 'Counter Pickup', status: 'PREPARING', estimatedMinutes: 8, createdAt: '2027-01-05T10:00:00Z' }
      : []
    return new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }))
})
afterEach(cleanup)

it('sells at the counter with ids, quantities and a discount type, and never a price or a wallet tender', async () => {
  render(<ConcessionsPage />)
  await screen.findByText('Register Tape')
  const counter = screen.getByText('Payment Tender:').parentElement!
  expect(counter.textContent).not.toContain('Wallet')

  fireEvent.click(await screen.findByRole('button', { name: /Popcorn.*Add/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Staff (-20%)' }))
  fireEvent.click(await screen.findByRole('button', { name: /Tender & Send.*\$8\.64/ }))

  await screen.findByRole('dialog', { name: /Receipt/ })
  await waitFor(() => expect(callsTo('/order')).toHaveLength(1))
  const [order] = callsTo('/order')
  expect(order.body).toEqual({
    items: [{ id: 'pop', quantity: 1 }], deliverySeat: 'Counter Pickup', paymentMethod: 'CARD', discountType: 'STAFF_20',
  })
  expect(order.key).toBeTruthy()
  expect(callsTo('/wallet/pay')).toHaveLength(0)
})
