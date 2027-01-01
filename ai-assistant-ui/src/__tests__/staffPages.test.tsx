import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import AdminPage from '@/app/admin/page'
import AgentPage from '@/app/agent/page'
import ManagerPage from '@/app/manager/page'

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('tab=theatre'),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
}))

let paths: string[]
let openStreams: { url: string; withCredentials?: boolean; isOpen: boolean }[]
const requests = (suffix: string) => paths.filter((p) => p.endsWith(suffix)).length

class FakeEventSource {
  stream: (typeof openStreams)[number]
  constructor(url: string, init?: EventSourceInit) {
    this.stream = { url, withCredentials: init?.withCredentials, isOpen: true }
    openStreams.push(this.stream)
  }
  addEventListener() {}
  close() {
    this.stream.isOpen = false
  }
}

beforeEach(() => {
  paths = []
  openStreams = []
  vi.stubGlobal('EventSource', FakeEventSource)
  vi.stubGlobal('WebSocket', class { static OPEN = 1; readyState = 0; close() {} send() {} })
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const { pathname: path, searchParams } = new URL(url, 'http://localhost')
    paths.push(path)
    const isMe = path.endsWith('/auth/me')
    const isAnalytics = path.includes('/analytics')
    const payload = isMe
      ? { userId: 'x', email: 'x@b.co', role: 'EXECUTIVE_ADMIN', isAuthenticated: true, permissions: ['ADMIN_ACCESS', 'MANAGE_THEATRE', 'AGENT_ORCHESTRATE', 'VIEW_BOX_OFFICE'] }
      : isAnalytics
      ? { kpis: { totalGrossRevenue: 1234.5, totalTicketsSold: 3, concessionsRevenue: 1, avgTicketPrice: 20, circuitOccupancyRate: 10, fnbAttachRate: 5, grossChangePct: null, ticketsChangePct: -12 }, genreTrends: [], aiRecommendations: [] }
      : path.endsWith('/movies/auditoriums')
      ? [{ id: 'a1', name: 'Grand', format: 'IMAX' }, { id: 'a2', name: 'Studio', format: 'Digital' }]
      : path.endsWith('/tickets/seat-plan')
      ? {
          tiers: [{ id: 'SOFA', name: 'Love Sofa', shortName: 'Sofa', description: '', basePrice: 31 }],
          seats: [{ id: searchParams.get('auditoriumId') === 'a1' ? 'G1' : 'H9', row: '', number: 1, tier: 'SOFA', viewRank: 1 }],
        }
      : []
    return new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }))
})
afterEach(cleanup)

it('loads promotions once, not in a loop, and shows only known trends', async () => {
  render(<AdminPage />)
  expect((await screen.findAllByText(/\$1,234\.50/)).length).toBeGreaterThan(0)
  expect(screen.getByText(/-12%/)).toBeTruthy()
  expect(screen.queryByText(/null%|\+0%/)).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: /promo/i }))
  await waitFor(() => expect(paths.some((p) => p.includes('/promos'))).toBe(true))
  const count = () => paths.filter((p) => p.includes('/promos')).length
  const before = count()
  await new Promise((r) => setTimeout(r, 200))
  expect(count()).toBe(before)
  expect(requests('/auth/me')).toBeLessThan(5)
})

it('closes the swarm stream when the page is left', async () => {
  const { unmount } = render(<AgentPage />)
  fireEvent.click(await screen.findByRole('button', { name: 'SSE Stream' }))
  fireEvent.click(screen.getByRole('button', { name: /Launch Swarm/ }))
  expect(openStreams).toHaveLength(1)
  expect(openStreams[0]).toMatchObject({ withCredentials: true, isOpen: true })
  unmount()
  expect(openStreams[0].isOpen).toBe(false)
})

it('shows the seats and prices of the chosen auditorium', async () => {
  render(<ManagerPage />)
  expect(await screen.findByText('Love Sofa')).toBeTruthy()
  expect(screen.getByText('$31.00')).toBeTruthy()
  expect(screen.getByText('G1')).toBeTruthy()
  fireEvent.click(screen.getByTitle('Studio'))
  expect(await screen.findByText('H9')).toBeTruthy()
  expect(screen.queryByText('G1')).toBeNull()
})
