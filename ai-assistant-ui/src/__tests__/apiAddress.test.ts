import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const sockets: string[] = []
beforeEach(() => {
  vi.resetModules()
  sockets.length = 0
  vi.stubGlobal('WebSocket', class { constructor(url: string) { sockets.push(url) } })
  vi.stubGlobal('fetch', vi.fn(async () => new Response('[]')))
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

async function addresses() {
  const { apiClient } = await import('@/services/apiClient')
  const { agentService } = await import('@/services/agentService')
  await apiClient.get('/api/v1/movies')
  agentService.openSocket()
  return [vi.mocked(fetch).mock.calls[0][0], sockets[0]]
}

it('uses the address of the page when the API address is empty, so one build fits every domain', async () => {
  vi.stubEnv('NEXT_PUBLIC_API_URL', '')
  vi.stubGlobal('location', new URL('https://cinema.example.com/booking'))
  expect(await addresses()).toEqual(['/api/v1/movies', 'wss://cinema.example.com/ws/agents'])
})

it('uses the configured API address', async () => {
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://localhost:9999')
  expect(await addresses()).toEqual(['http://localhost:9999/api/v1/movies', 'ws://localhost:9999/ws/agents'])
})
