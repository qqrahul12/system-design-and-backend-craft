import { beforeEach, expect, it, vi } from 'vitest'
import { openLiveStream, restartLiveStreams } from '@/services/liveStream'

let sources: FakeSource[]
class FakeSource {
  onopen: (() => void) | null = null
  onerror: (() => void) | null = null
  isOpen = true
  listeners: Record<string, (e: MessageEvent) => void> = {}
  constructor(public url: string) { sources.push(this) }
  addEventListener(name: string, listener: (e: MessageEvent) => void) { this.listeners[name] = listener }
  close() { this.isOpen = false }
  send(name: string, data: string) { this.listeners[name]?.({ data } as MessageEvent) }
}
const open = () => sources.filter((s) => s.isOpen)
const setHidden = (hidden: boolean) => {
  Object.defineProperty(document, 'hidden', { value: hidden, configurable: true })
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  setHidden(false)
  sources = []
  vi.stubGlobal('EventSource', FakeSource)
})

it('uses one connection for everyone who listens to the same stream', () => {
  const [a, b] = [openLiveStream('/seats'), openLiveStream('/seats')]
  const [onA, onB] = [vi.fn(), vi.fn()]
  a.addEventListener('seat', onA)
  b.addEventListener('seat', onB)
  expect(open()).toHaveLength(1)
  open()[0].send('seat', '1')
  expect(onA).toHaveBeenCalledTimes(1)
  expect(onB).toHaveBeenCalledTimes(1)
  a.close()
  a.close()
  expect(open()).toHaveLength(1)
  b.close()
  expect(open()).toHaveLength(0)
})

it('tells a late listener that the stream is already connected', async () => {
  const a = openLiveStream('/seats')
  sources[0].onopen?.()
  const b = openLiveStream('/seats')
  b.onopen = vi.fn()
  await Promise.resolve()
  expect(b.onopen).toHaveBeenCalledTimes(1)
  a.close()
  b.close()
})

it('frees the connection in a hidden tab, then catches up', () => {
  const stream = openLiveStream('/seats')
  const onEvent = vi.fn()
  stream.onresume = vi.fn()
  stream.onerror = vi.fn()
  stream.addEventListener('seat', onEvent)
  sources[0].onopen?.()
  expect(stream.onresume).not.toHaveBeenCalled()
  setHidden(true)
  expect(open()).toHaveLength(0)
  expect(stream.onerror).toHaveBeenCalledTimes(1)
  setHidden(false)
  expect(open()).toHaveLength(1)
  open()[0].onopen?.()
  expect(stream.onresume).toHaveBeenCalledTimes(1)
  open()[0].send('seat', '1')
  expect(onEvent).toHaveBeenCalledTimes(1)
  stream.close()
})

it('reconnects as the new user after signing in or out', () => {
  const stream = openLiveStream('/orders')
  restartLiveStreams()
  expect(sources).toHaveLength(2)
  expect(open()).toHaveLength(1)
  stream.close()
  expect(open()).toHaveLength(0)
})
