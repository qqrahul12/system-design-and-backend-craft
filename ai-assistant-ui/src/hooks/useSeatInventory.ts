'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { isSameScreening, type Screening } from '@/lib/screening'
import {
  getErrorMessage,
  openLiveStream,
  SEAT_EVENTS_PATH,
  ticketService,
  type Seat,
  type SeatEvent,
  type SeatTierInfo,
} from '@/services'

interface Inventory {
  /** Screening this inventory belongs to */
  key: string
  occupied: string[]
  locked: string[]
  seats: Seat[]
  bestSeats: string[]
  tiers: Record<string, SeatTierInfo>
}

const NO_SEATS: Seat[] = []

const add = (list: string[], seats: string[]) => Array.from(new Set([...list, ...seats]))
const without = (list: string[], seats: string[]) => list.filter((s) => !seats.includes(s))

/**
 * Live seat map of one screening: loaded from the server and kept current by its events.
 * Events of other screenings are ignored.
 */
export function useSeatInventory(screening: Screening | null, onEvent: (event: SeatEvent, seats: string[]) => void) {
  const [inventory, setInventory] = useState<Inventory | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLive, setIsLive] = useState(false)
  const [attempt, setAttempt] = useState(0)

  const key = screening && JSON.stringify(screening)
  const screeningRef = useRef(screening)
  screeningRef.current = screening
  const onEventRef = useRef(onEvent)
  onEventRef.current = onEvent

  const reload = useCallback(() => setAttempt((n) => n + 1), [])

  useEffect(() => {
    const current = screeningRef.current
    if (key === null || !current) return
    const controller = new AbortController()
    ticketService.getAuditoriumSeats(current, controller.signal).then(
      (data) => {
        if (controller.signal.aborted) return
        setError(null)
        setInventory({
          key,
          occupied: data.occupiedSeats ?? [],
          locked: data.lockedSeats ?? [],
          seats: data.seats,
          bestSeats: data.bestSeats,
          tiers: data.tierCatalog,
        })
      },
      (err: unknown) => {
        if (!controller.signal.aborted) setError(getErrorMessage(err, 'The seat map could not be loaded'))
      }
    )
    return () => controller.abort()
  }, [key, attempt])

  const update = useCallback(
    (change: (current: Inventory) => Partial<Inventory>) =>
      setInventory((prev) => (prev ? { ...prev, ...change(prev) } : prev)),
    []
  )

  useEffect(() => {
    const source = openLiveStream(SEAT_EVENTS_PATH)
    source.onopen = () => setIsLive(true)
    source.onerror = () => setIsLive(false)
    source.onresume = reload
    source.addEventListener('seat-update', (e: MessageEvent) => {
      let event: SeatEvent
      try {
        event = JSON.parse(e.data)
      } catch {
        return
      }
      // Concerns every screening and names none
      if (event.event === 'ALL_LOCKS_RELEASED') {
        reload()
        return
      }
      if (!isSameScreening(event, screeningRef.current)) return
      const seats = Array.isArray(event.seats) ? event.seats : []
      if (event.event === 'LOCK_ACQUIRED') {
        update((c) => ({ locked: add(c.locked, seats) }))
      } else if (event.event === 'LOCK_RELEASED') {
        update((c) => ({ locked: without(c.locked, seats) }))
      } else if (event.event === 'TICKET_CANCELLED') {
        update((c) => ({ occupied: without(c.occupied, seats) }))
      } else if (event.event === 'TICKET_ISSUED') {
        update((c) => ({ occupied: add(c.occupied, seats), locked: without(c.locked, seats) }))
      }
      onEventRef.current(event, seats)
    })
    return () => source.close()
  }, [reload, update])

  const markReleased = useCallback((seats: string[]) => update((c) => ({ locked: without(c.locked, seats) })), [update])
  const markSold = useCallback(
    (seats: string[]) => update((c) => ({ occupied: add(c.occupied, seats), locked: without(c.locked, seats) })),
    [update]
  )

  const current = inventory !== null && inventory.key === key ? inventory : null
  return {
    occupied: current?.occupied ?? [],
    locked: current?.locked ?? [],
    seats: current?.seats ?? NO_SEATS,
    bestSeats: current?.bestSeats ?? [],
    tiers: current?.tiers ?? {},
    /** False until the map of this very screening has arrived */
    isReady: current !== null,
    error: current ? null : error,
    isLive,
    reload,
    markReleased,
    markSold,
  }
}
