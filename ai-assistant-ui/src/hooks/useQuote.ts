'use client'

import { useEffect, useState } from 'react'
import { getErrorMessage } from '@/services'

const DEBOUNCE_MS = 200

/**
 * Keeps a server quote in step with a request. The quote is cleared as soon as the request
 * changes, so a price is never shown for a cart it does not belong to.
 *
 * @param requestKey identifies the request; null when there is nothing to quote
 */
export function useQuote<T>(requestKey: string | null, fetchQuote: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<{ key: string; quote: T | null; error: string | null } | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (requestKey === null) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      fetchQuote(controller.signal).then(
        (quote) => {
          if (!controller.signal.aborted) setState({ key: requestKey, quote, error: null })
        },
        (err: unknown) => {
          if (controller.signal.aborted) return
          setState({ key: requestKey, quote: null, error: getErrorMessage(err, 'Price is unavailable right now') })
        }
      )
    }, DEBOUNCE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
    // requestKey stands for everything fetchQuote reads
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey, attempt])

  const current = state !== null && state.key === requestKey ? state : null
  return {
    quote: current?.quote ?? null,
    error: current?.error ?? null,
    isQuoting: requestKey !== null && current === null,
    retry: () => {
      setState(null)
      setAttempt((n) => n + 1)
    },
  }
}
