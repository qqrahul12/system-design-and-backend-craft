import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useSeatLock } from '@/hooks/useSeatLock'
import { ticketService } from '@/services'

const screening = {
  movieTitle: 'Inception',
  showDate: '2027-01-02',
  showTime: '7:30 PM',
  format: 'IMAX 70mm',
  cinemaId: 'flagship-lincoln',
}

describe('useSeatLock', () => {
  let issued = 0
  beforeEach(() => {
    issued = 0
    vi.spyOn(ticketService, 'unlockSeats').mockResolvedValue(undefined)
    vi.spyOn(ticketService, 'lockSeats').mockImplementation(async ({ seats }) => ({
      ...screening,
      seats,
      lockToken: `lock-${++issued}`,
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
    }))
  })

  it('sends the full selection and the previous token, even for clicks made while a request is running', async () => {
    const { result } = renderHook(() => useSeatLock(() => {}))
    await act(async () => {
      await Promise.all([result.current.hold(screening, ['C3']), result.current.hold(screening, ['C3', 'C4'])])
    })
    expect(vi.mocked(ticketService.lockSeats).mock.calls.map(([p]) => [p.seats, p.replaceLockToken])).toEqual([
      [['C3'], undefined],
      [['C3', 'C4'], 'lock-1'],
    ])
    expect(result.current.lock?.lockToken).toBe('lock-2')
  })

  it('keeps the previous hold when the server refuses the new one', async () => {
    const { result } = renderHook(() => useSeatLock(() => {}))
    await act(async () => {
      await result.current.hold(screening, ['C3'])
    })
    vi.mocked(ticketService.lockSeats).mockRejectedValueOnce(new Error('Seat taken'))
    await act(async () => {
      await expect(result.current.hold(screening, ['C3', 'C4'])).rejects.toThrow('Seat taken')
    })
    expect(result.current.lock?.seats).toEqual(['C3'])
  })

  it('unlocks on release and when the page is left', async () => {
    const { result, unmount } = renderHook(() => useSeatLock(() => {}))
    await act(async () => {
      await result.current.hold(screening, ['C3'])
      await result.current.release()
    })
    expect(ticketService.unlockSeats).toHaveBeenLastCalledWith('lock-1')
    expect(result.current.lock).toBeNull()
    await act(async () => {
      await result.current.hold(screening, ['D3'])
    })
    unmount()
    await vi.waitFor(() => expect(ticketService.unlockSeats).toHaveBeenLastCalledWith('lock-2'))
  })
})
