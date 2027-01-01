'use client'

import { useState, useEffect, useCallback } from 'react'
import { RefreshCw, Send, AlertTriangle, CheckCircle2, Clock } from 'lucide-react'
import { getErrorMessage, notificationService, type OutboxEvent } from '@/services'

export function OutboxMonitorPanel() {
  const [events, setEvents] = useState<OutboxEvent[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retryingId, setRetryingId] = useState<string | null>(null)

  const loadEvents = useCallback(async () => {
    setIsLoading(true)
    try {
      const list = await notificationService.getOutboxEvents(25)
      if (Array.isArray(list)) setEvents(list)
      setError(null)
    } catch (err) {
      setError(getErrorMessage(err, 'Outbox events could not be loaded'))
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadEvents()
    const timer = setInterval(loadEvents, 8000)
    return () => clearInterval(timer)
  }, [loadEvents])

  const handleRetry = async (eventId: string) => {
    setRetryingId(eventId)
    try {
      await notificationService.retryOutboxEvent(eventId)
      await loadEvents()
    } catch (err) {
      setError(getErrorMessage(err, 'The event could not be retried'))
    } finally {
      setRetryingId(null)
    }
  }

  return (
    <div className="rounded-2xl border border-[#222] bg-[#121212] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Send className="h-4 w-4 text-purple-400" />
            Transactional Outbox &amp; SKIP LOCKED Relay Monitor
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            PostgreSQL SSOT outbox polled via <code>FOR UPDATE SKIP LOCKED</code> and dispatched on Java 21 Virtual Threads.
          </p>
        </div>
        <button
          type="button"
          onClick={loadEvents}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1a1a1a] border border-[#2a2a2a] text-xs font-medium text-zinc-300 hover:text-white transition"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh Outbox
        </button>
      </div>

      {error && <p role="alert" className="text-xs text-red-400">{error}</p>}

      {events.length === 0 ? (
        <p className="text-xs text-zinc-500 py-6 text-center">No outbox events recorded yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#222] text-zinc-400">
                <th className="py-2 pr-3">Event ID</th>
                <th className="py-2 pr-3">Type</th>
                <th className="py-2 pr-3">Aggregate</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Retries</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1c1c1c]">
              {events.map((evt) => (
                <tr key={evt.eventId} className="hover:bg-[#161616]">
                  <td className="py-2 pr-3 font-mono text-zinc-300">{evt.eventId}</td>
                  <td className="py-2 pr-3 font-mono text-purple-300">{evt.eventType}</td>
                  <td className="py-2 pr-3 text-zinc-300">
                    {evt.aggregateType}:{evt.aggregateId}
                  </td>
                  <td className="py-2 pr-3">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        evt.status === 'DISPATCHED'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : evt.status === 'FAILED_DLQ'
                          ? 'bg-rose-500/15 text-rose-300'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {evt.status === 'DISPATCHED' ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : evt.status === 'FAILED_DLQ' ? (
                        <AlertTriangle className="h-3 w-3" />
                      ) : (
                        <Clock className="h-3 w-3" />
                      )}
                      {evt.status}
                    </span>
                  </td>
                  <td className="py-2 pr-3 font-mono text-zinc-400">{evt.retryCount}</td>
                  <td className="py-2 text-right">
                    {evt.status === 'FAILED_DLQ' ? (
                      <button
                        type="button"
                        onClick={() => handleRetry(evt.eventId)}
                        disabled={retryingId === evt.eventId}
                        className="px-2.5 py-1 rounded bg-purple-600/30 border border-purple-500/40 text-purple-200 hover:bg-purple-600/40 text-[11px] font-semibold"
                      >
                        {retryingId === evt.eventId ? 'Requeueing...' : 'Retry DLQ'}
                      </button>
                    ) : (
                      <span className="text-zinc-600 font-mono text-[10px]">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
