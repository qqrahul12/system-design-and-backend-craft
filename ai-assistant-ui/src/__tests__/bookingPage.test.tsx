import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import BookingPage from '@/app/booking/page'

interface Call {
  path: string
  method: string
  body: Record<string, unknown>
  key: string | null
}

let calls: Call[]
let signedIn: boolean
let issueStatus: number[]
let venues: unknown[]
let releaseDate: string | undefined

const movie = {
  id: 1, title: 'Dune', genre: 'Sci-Fi', rating: 9, year: 2026, duration: '2h', price: 20, aiPick: false,
  synopsis: 'Sand', suggestedSeats: [], showtimes: '4:00 PM, 7:30 PM',
}
const venue = {
  id: 'flagship-lincoln', name: 'Lincoln Square', shortName: 'Lincoln', features: [],
  screens: [{ id: 'a1', name: 'Auditorium 1', format: 'IMAX 70mm' }],
}

const seat = (id: string, tier: string, viewRank = 50) => ({ id, row: id[0], number: Number(id.slice(1)), tier, viewRank })
const seatMap = {
  occupiedSeats: ['C2'], lockedSeats: [], totalSeats: 5, bestSeats: ['C4', 'G12'],
  seats: [seat('B1', 'STANDARD'), seat('C2', 'SOFA', 1), seat('C3', 'SOFA', 2), seat('C4', 'SOFA', 3), seat('G12', 'SOFA')],
  tierCatalog: {
    SOFA: { name: 'Love Sofa', shortName: 'Sofa', price: 31, description: '' },
    STANDARD: { name: 'Standard Stadium', shortName: 'Std', price: 12.5, description: '' },
  },
}

function respond(path: string, body: Record<string, unknown>): [number, unknown] {
  if (path.endsWith('/auth/me')) {
    return [200, signedIn ? { email: 'a@b.co', role: 'PATRON', isAuthenticated: true, permissions: [] } : { email: '', role: 'GUEST', isAuthenticated: false }]
  }
  if (path.endsWith('/movies')) return [200, [{ ...movie, releaseDate }]]
  if (path.endsWith('/movies/cinemas')) return [200, venues]
  if (path.endsWith('/tickets/seats')) return [200, seatMap]
  if (path.endsWith('/tickets/quote')) return [200, { items: [], subtotal: 50, discount: 0, total: 50, appliedPromos: [], rejectedReasons: [] }]
  if (path.endsWith('/tickets/lock')) {
    return [200, { ...body, lockToken: `L${(body.seats as string[]).length}`, expiresAt: new Date(Date.now() + 600000).toISOString() }]
  }
  if (path.endsWith('/tickets/issue')) {
    const status = issueStatus.shift() ?? 200
    return status === 200
      ? [200, { ...body, ticketId: 'T1', auditorium: 'Auditorium 1', totalPaid: 50, qrPayload: 'q', status: 'ISSUED', issuedAt: '' }]
      : [status, { status, error: 'x', message: 'Card declined' }]
  }
  if (path.endsWith('/wallet')) return [200, { balance: 80, currency: 'USD' }]
  return [200, []]
}

const callsTo = (suffix: string) => calls.filter((c) => c.path.endsWith(suffix))

beforeEach(() => {
  calls = []
  vi.setSystemTime(new Date(2027, 0, 5, 17, 0))
  signedIn = true
  issueStatus = []
  venues = [venue]
  releaseDate = undefined
  vi.stubGlobal('EventSource', class { addEventListener() {} close() {} })
  Element.prototype.scrollIntoView = vi.fn()
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const path = new URL(url, 'http://localhost').pathname
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : {}
    calls.push({ path, method: init.method ?? 'GET', body, key: new Headers(init.headers).get('Idempotency-Key') })
    const [status, payload] = respond(path, body)
    return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } })
  }))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const screeningFields = {
  movieTitle: 'Dune', showDate: '2027-01-05', showTime: '7:30 PM', format: 'IMAX 70mm', cinemaId: 'flagship-lincoln',
}

async function pickSeats(...seats: string[]) {
  await screen.findAllByText('Dune')
  await waitFor(() => expect(callsTo('/movies/cinemas')).toHaveLength(1))
  fireEvent.click(await screen.findByRole('button', { name: 'Book Seats' }))
  for (const seat of seats) {
    const button = await screen.findByRole('button', { name: new RegExp(`^${seat} `) })
    await waitFor(() => expect(button.closest('fieldset')).toHaveProperty('disabled', false))
    fireEvent.click(button)
  }
}

describe('BookingPage seat map', () => {
  it('shows exactly the seats, tiers and prices of the server', async () => {
    render(<BookingPage />)
    await pickSeats('G12')
    const labels = within(screen.getByRole('group', { name: 'Seats' })).getAllByRole('button').map((b) => b.getAttribute('aria-label'))
    expect(labels).toEqual([
      'B1 • Standard Stadium • from $12.50', 'C2 • Love Sofa • from $31.00 • Occupied', 'C3 • Love Sofa • from $31.00',
      'C4 • Love Sofa • from $31.00', 'G12 • Love Sofa • from $31.00',
    ])
    expect(screen.getByText('Love Sofa (from $31.00)')).toBeTruthy()
    expect(screen.getByText('G12 (Sofa)')).toBeTruthy()
    expect(screen.queryByText(/VIP Recliner \(/)).toBeNull()
  })

  it('offers no showing while the cinemas are unknown', async () => {
    venues = []
    render(<BookingPage />)
    await screen.findAllByText('Dune')
    fireEvent.click(await screen.findByRole('button', { name: 'Book Seats' }))
    await new Promise((r) => setTimeout(r, 50))
    expect(callsTo('/tickets/seats')).toHaveLength(0)
    expect(screen.queryByText('Standard 4K Laser')).toBeNull()
  })

  it('selects the best free seats of the server', async () => {
    render(<BookingPage />)
    await pickSeats()
    fireEvent.click(await screen.findByRole('button', { name: 'Select Best Free Seats' }))
    await waitFor(() => expect(callsTo('/tickets/lock').at(-1)?.body.seats).toEqual(['C4', 'G12']))
  })
})

describe('BookingPage dates', () => {
  it('starts on the release date of a film that has not opened yet', async () => {
    releaseDate = '2027-01-21'
    render(<BookingPage />)
    await pickSeats('C3')
    await waitFor(() => expect(callsTo('/tickets/lock').at(-1)?.body.showDate).toBe('2027-01-21'))
    expect(screen.getByRole('button', { name: /Jan 21$/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Jan 5$/ })).toBeNull()
  })
})

describe('BookingPage checkout', () => {
  it('holds the full selection, then pays in one call and reuses the key on retry', async () => {
    issueStatus = [402, 200]
    render(<BookingPage />)
    await waitFor(() => expect(callsTo('/wallet')).toHaveLength(1))
    await pickSeats('C3', 'C4')
    await waitFor(() => expect(callsTo('/tickets/lock')).toHaveLength(2))
    expect(callsTo('/tickets/lock')[1].body).toEqual({ ...screeningFields, seats: ['C3', 'C4'], replaceLockToken: 'L1' })

    fireEvent.click(await screen.findByRole('button', { name: /Pay with Wallet.*\$50\.00/ }))
    await screen.findByText(/Card declined/)
    fireEvent.click(await screen.findByRole('button', { name: /Pay with Wallet.*\$50\.00/ }))
    await screen.findByText(/Admission Confirmed/)

    const [first, second] = callsTo('/tickets/issue')
    expect(first.body).toEqual({
      ...screeningFields, auditorium: 'Auditorium 1', seats: ['C3', 'C4'], paymentMethod: 'WALLET', lockToken: 'L2',
    })
    expect(first.key).toBeTruthy()
    expect(second.key).toBe(first.key)
    expect(callsTo('/wallet/pay')).toHaveLength(0)
  })

  it('never locks for a guest and asks them to sign in at checkout', async () => {
    signedIn = false
    render(<BookingPage />)
    await pickSeats('C3')
    fireEvent.click(await screen.findByRole('button', { name: /Pay with Wallet.*\$50\.00/ }))
    expect(await screen.findByRole('dialog', { name: 'Sign In to Confirm Reservation' })).toBeTruthy()
    expect(callsTo('/tickets/lock')).toHaveLength(0)
    expect(callsTo('/tickets/issue')).toHaveLength(0)
  })
})
