import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, apiClient, openEventStream } from '@/services/apiClient'

const fastRetry = { baseDelayMs: 1, jitterMs: 0, maxDelayMs: 2 }

const json = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('apiClient', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it.each([500, 502, 503, 504, 429, 408])('never retries a plain POST on HTTP %i', async (status) => {
    fetchMock.mockImplementation(async () => json(status))
    await expect(apiClient.post('/x', {}, { retry: fastRetry })).rejects.toBeInstanceOf(ApiError)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('never retries a plain POST or PATCH on a network error, even when the caller asks for retries', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(
      apiClient.post('/x', {}, { retry: { ...fastRetry, shouldRetry: () => true } })
    ).rejects.toMatchObject({ isConnectionError: true })
    await expect(apiClient.patch('/x', {}, { retry: true })).rejects.toMatchObject({ isConnectionError: true })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('never retries a plain POST on a timeout', async () => {
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal!.addEventListener('abort', () => reject(init.signal!.reason))
        })
    )
    await expect(apiClient.post('/x', {}, { retry: { ...fastRetry, timeoutMs: 5 } })).rejects.toBeInstanceOf(ApiError)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('retries a POST that carries an Idempotency-Key, sending the same key each time', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    fetchMock.mockImplementationOnce(async () => json(503))
    fetchMock.mockImplementationOnce(async () => json(200, { ok: true }))
    await expect(
      apiClient.post('/x', {}, { retry: fastRetry, headers: { 'Idempotency-Key': 'key-1' } })
    ).resolves.toEqual({ ok: true })
    const keys = fetchMock.mock.calls.map(([, init]) => (init.headers as Headers).get('Idempotency-Key'))
    expect(keys).toEqual(['key-1', 'key-1', 'key-1'])
  })

  it('retries GET on 503 and does not retry a 409', async () => {
    fetchMock.mockImplementationOnce(async () => json(503)).mockImplementationOnce(async () => json(200, [1]))
    await expect(apiClient.get('/x', { retry: fastRetry })).resolves.toEqual([1])
    expect(fetchMock).toHaveBeenCalledTimes(2)
    fetchMock.mockClear()
    fetchMock.mockImplementation(async () => json(409))
    await expect(apiClient.get('/x', { retry: fastRetry })).rejects.toMatchObject({ status: 409 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('sends cookies and never sends a role header', async () => {
    localStorage.setItem('cinemind_role', 'EXECUTIVE_ADMIN')
    fetchMock.mockImplementation(async () => json(200))
    await apiClient.get('/x')
    await apiClient.post('/x', {})
    for (const [, init] of fetchMock.mock.calls) {
      expect(init.credentials).toBe('include')
      expect((init.headers as Headers).has('X-Role')).toBe(false)
    }
  })

  it('surfaces the message from the backend error body', async () => {
    fetchMock.mockImplementation(async () => json(409, { status: 409, error: 'Conflict', message: 'Seat C3 is taken' }))
    await expect(apiClient.post('/x', {})).rejects.toThrow('Seat C3 is taken')
  })

  it('opens event streams with credentials', () => {
    const ctor = vi.fn()
    vi.stubGlobal('EventSource', ctor)
    openEventStream('/api/v1/tickets/seats/stream')
    expect(ctor).toHaveBeenCalledWith(expect.stringContaining('/api/v1/tickets/seats/stream'), { withCredentials: true })
  })
})
