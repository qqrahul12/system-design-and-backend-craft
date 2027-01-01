import { expect, it } from 'vitest'
import { rbacPolicyEngine } from '@/services'
import type { UserPersona } from '@/services/authService'

// The permissions the server gives a newly registered customer
const customer = { role: 'STANDARD_GUEST', isAuthenticated: true, permissions: ['BOOK_SEATS', 'ORDER_FNB', 'VIEW_TICKETS'] } as unknown as UserPersona

it.each(['/booking', '/concessions', '/chat', '/tickets', '/wallet', '/split', '/profile'])('a customer can open %s', (path) => {
  expect(rbacPolicyEngine.canAccessRoute(customer, path)).toBe(true)
})

it.each(['/manager', '/admin', '/agent', '/tracing', '/analytics', '/documents'])('a customer cannot open %s', (path) => {
  expect(rbacPolicyEngine.canAccessRoute(customer, path)).toBe(false)
})
