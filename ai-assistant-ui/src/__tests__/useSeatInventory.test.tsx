import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSeatInventory } from '@/hooks/useSeatInventory'
import { ticketService } from '@/services'

const screening = {
  movieTitle: 'Dune',
  showDate: '2027-01-05',
  showTime: '7:30 PM',
  format: 'IMAX 70mm',
  cinemaId: 'flagship-lincoln',
}

let emit: (data: unknown) => void

class FakeEventSource {
  onopen = null
  onerror = null
  addEventListener(_: string, listener: (e: { data: string }) => void) {
    emit = (data) => listener({ data: JSON.stringify(data) })
  }
  close() {}
}

beforeEach(() => {
  vi.restoreAllMocks()
  vi.stubGlobal('EventSource', FakeEventSource)
})

describe('useSeatInventory', () => {
  it('applies events of its own screening only', async () => {
    vi.spyOn(ticketService, 'getAuditoriumSeats').mockResolvedValue({
      movieTitle: 'Dune', showTime: '7:30 PM', totalSeats: 30, seats: [], bestSeats: [], tierCatalog: {}, occupiedSeats: ['A1'], lockedSeats: [],
    })
    const onEvent = vi.fn()
    const { result } = renderHook(() => useSeatInventory(screening, onEvent))
    await waitFor(() => expect(result.current.isReady).toBe(true))

    act(() => emit({ ...screening, showDate: '2027-01-06', event: 'TICKET_ISSUED', seats: ['C3'] }))
    act(() => emit({ event: 'LOCK_ACQUIRED', seats: ['C4'] }))
    expect(result.current.occupied).toEqual(['A1'])
    expect(result.current.locked).toEqual([])
    expect(onEvent).not.toHaveBeenCalled()

    act(() => emit({ ...screening, event: 'LOCK_ACQUIRED', seats: ['C3'] }))
    expect(result.current.locked).toEqual(['C3'])
    act(() => emit({ ...screening, event: 'TICKET_ISSUED', seats: ['C3'] }))
    expect(result.current.occupied).toEqual(['A1', 'C3'])
    expect(result.current.locked).toEqual([])
  })

  it('reports a failed load instead of inventing occupied seats', async () => {
    vi.spyOn(ticketService, 'getAuditoriumSeats').mockRejectedValue(new Error('down'))
    const { result } = renderHook(() => useSeatInventory(screening, () => {}))
    await waitFor(() => expect(result.current.error).toBeTruthy())
    expect(result.current.occupied).toEqual([])
    expect(result.current.isReady).toBe(false)
  })
})
