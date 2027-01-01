'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Screening } from '@/lib/screening'
import { ticketService, type SeatLock } from '@/services'

/**
 * Holds seats for one screening at a time. Every hold sends the full selection with the previous
 * token, and requests run one after another, so quick clicks can neither leak a hold nor lose seats.
 */
export function useSeatLock(onExpire: () => void) {
  const [lock, setLock] = useState<SeatLock | null>(null)
  const [secondsRemaining, setSecondsRemaining] = useState(0)
  const [pending, setPending] = useState(0)
  const lockRef = useRef<SeatLock | null>(null)
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const onExpireRef = useRef(onExpire)
  onExpireRef.current = onExpire

  const store = useCallback((next: SeatLock | null) => {
    lockRef.current = next
    setLock(next)
    setSecondsRemaining(next ? secondsUntil(next.expiresAt) : 0)
  }, [])

  const enqueue = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    setPending((n) => n + 1)
    const run = queue.current.then(task, task)
    queue.current = run.catch(() => {})
    return run.finally(() => setPending((n) => n - 1))
  }, [])

  const release = useCallback(
    (): Promise<void> =>
      enqueue(async () => {
        const held = lockRef.current
        if (!held) return
        store(null)
        // An unreleased hold expires on the server by itself
        await ticketService.unlockSeats(held.lockToken).catch(() => {})
      }),
    [enqueue, store]
  )

  /** Holds exactly these seats. Rejects, keeping the previous hold, when the server refuses. */
  const hold = useCallback(
    (screening: Screening, seats: string[]): Promise<SeatLock> =>
      enqueue(async () => {
        const next = await ticketService.lockSeats({
          ...screening,
          seats,
          ...(lockRef.current ? { replaceLockToken: lockRef.current.lockToken } : {}),
        })
        store(next)
        return next
      }),
    [enqueue, store]
  )

  /** Seats held right now, readable from callbacks that outlive a render. */
  const getHeldSeats = useCallback(() => lockRef.current?.seats ?? [], [])

  /** Forgets a hold the server has already consumed, for example by issuing the ticket. */
  const clear = useCallback(() => store(null), [store])

  useEffect(() => {
    if (!lock) return
    const timer = setInterval(() => {
      const left = secondsUntil(lock.expiresAt)
      setSecondsRemaining(left)
      if (left === 0) {
        clearInterval(timer)
        store(null)
        onExpireRef.current()
      }
    }, 1000)
    return () => clearInterval(timer)
  }, [lock, store])

  // Free the seats when the patron leaves the page
  useEffect(
    () => () => {
      void queue.current.then(() => {
        const held = lockRef.current
        lockRef.current = null
        if (held) ticketService.unlockSeats(held.lockToken).catch(() => {})
      })
    },
    []
  )

  return { lock, secondsRemaining, isLocking: pending > 0, hold, release, clear, getHeldSeats }
}

function secondsUntil(iso: string): number {
  return Math.max(0, Math.floor((new Date(iso).getTime() - Date.now()) / 1000))
}
