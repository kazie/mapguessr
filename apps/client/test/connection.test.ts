import { ALIVE_EVERY_MS } from '@mapguessr/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, type EffectScope } from 'vue'
import { useRoomConnection } from '@/connection/useRoomConnection.ts'
import { fakeView } from '@/dev/fakes.ts'
import { FakeSocket } from './fake-socket.ts'

const LOBBY = fakeView({ kind: 'lobby', matching: { unseen: 10, total: 20 } })
const HELLO = { type: 'hello', as: 'screen' } as const

let scope: EffectScope
function connect() {
  const connection = scope.run(() => useRoomConnection('ABCD', HELLO))
  if (!connection) throw new Error('The scope had stopped')
  return connection
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('WebSocket', FakeSocket)
  FakeSocket.opened = []
  scope = effectScope()
})
afterEach(() => {
  scope.stop()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('the room connection', () => {
  it('says hello before anything else and shows the view it gets', () => {
    const { view, status } = connect()
    expect(status.value).toEqual({ kind: 'connecting' })
    FakeSocket.latest.accept(LOBBY)
    expect(FakeSocket.latest.url).toMatch(/\/ws\?room=ABCD$/)
    expect(FakeSocket.latest.sent).toEqual([HELLO])
    expect(view.value).toEqual(LOBBY)
    expect(status.value).toEqual({ kind: 'open' })
  })

  it('comes back after a lost connection and keeps the last view meanwhile', () => {
    const { view, status } = connect()
    FakeSocket.latest.accept(LOBBY)
    FakeSocket.latest.drop()
    expect(status.value).toEqual({ kind: 'reconnecting' })
    expect(view.value).toEqual(LOBBY)

    vi.advanceTimersByTime(500)
    expect(FakeSocket.opened).toHaveLength(2)
    FakeSocket.latest.accept(LOBBY)
    expect(status.value).toEqual({ kind: 'open' })
    expect(FakeSocket.latest.sent).toEqual([HELLO])
  })

  it('stops the clock while the round is paused', async () => {
    const { now } = connect()
    const started = Date.now()
    const round = { index: 0, count: 5, double: false }
    const question = { id: 'q', question: 'Where?', category: 'odd' } as const
    const reading = { kind: 'read', round, question, startedAt: started, opensAt: started + 9000 } as const
    FakeSocket.latest.accept({ ...fakeView(reading), now: started })
    vi.advanceTimersByTime(1000)
    FakeSocket.latest.deliver({ type: 'view', view: { ...fakeView(reading), now: started + 1000, paused: true } })
    await nextTick()
    vi.advanceTimersByTime(5000)
    expect(now.value).toBe(started + 1000)
  })

  it('waits longer after each failed attempt, but never more than 8 seconds', () => {
    connect()
    const waits = Array.from({ length: 8 }, () => {
      const attempts = FakeSocket.opened.length
      FakeSocket.latest.drop()
      let waited = 0
      while (FakeSocket.opened.length === attempts) {
        vi.advanceTimersByTime(50)
        waited += 50
      }
      return waited
    })
    expect(waits[0]).toBeLessThanOrEqual(500)
    expect(waits[3]).toBeGreaterThan(2500)
    expect(Math.max(...waits)).toBeLessThanOrEqual(8000)
  })

  it('tries at once when the device is online again', () => {
    connect()
    FakeSocket.latest.drop()
    window.dispatchEvent(new Event('online'))
    expect(FakeSocket.opened).toHaveLength(2)
  })

  it('stops for good on bye, until the player asks to come back', () => {
    const { status, view, reopen } = connect()
    FakeSocket.latest.accept(LOBBY)
    FakeSocket.latest.deliver({ type: 'bye', reason: 'replaced' })
    vi.advanceTimersByTime(60_000)
    window.dispatchEvent(new Event('online'))
    expect(status.value).toEqual({ kind: 'closed', reason: 'replaced' })
    expect(FakeSocket.opened).toHaveLength(1)

    reopen()
    FakeSocket.latest.accept(LOBBY)
    expect(status.value).toEqual({ kind: 'open' })
    expect(view.value).toEqual(LOBBY)
  })

  it('shows an error from the server for a few seconds', () => {
    const { error } = connect()
    FakeSocket.latest.accept(LOBBY)
    FakeSocket.latest.deliver({ type: 'error', message: 'Only the host can do that.' })
    expect(error.value).toBe('Only the host can do that.')
    vi.advanceTimersByTime(10_000)
    expect(error.value).toBeNull()
  })

  it('ignores what it does not understand', () => {
    const { view, status } = connect()
    FakeSocket.latest.accept(LOBBY)
    for (const data of ['not json', '42', '{"type":"unheard-of"}']) FakeSocket.latest.onmessage?.({ data })
    expect(status.value).toEqual({ kind: 'open' })
    expect(view.value).toEqual(LOBBY)
  })

  it('sends nothing while the connection is down', () => {
    const { send } = connect()
    const first = FakeSocket.latest
    first.accept(LOBBY)
    send({ type: 'lock' })
    first.drop()
    send({ type: 'lock' })
    expect(first.sent).toEqual([HELLO, { type: 'lock' }])
  })

  describe('when a connection dies without closing', () => {
    it('stays while the server says anything at all', () => {
      const { status } = connect()
      FakeSocket.latest.accept(LOBBY)
      for (let i = 0; i < 10; i++) {
        vi.advanceTimersByTime(2 * ALIVE_EVERY_MS)
        FakeSocket.latest.deliver({ type: 'alive' })
      }
      expect(FakeSocket.opened).toHaveLength(1)
      expect(status.value).toEqual({ kind: 'open' })
    })

    it('connects again when the server has fallen silent', () => {
      const { view, status } = connect()
      const dead = FakeSocket.latest
      dead.accept(LOBBY)
      vi.advanceTimersByTime(2 * ALIVE_EVERY_MS)
      expect(status.value).toEqual({ kind: 'open' })
      vi.advanceTimersByTime(ALIVE_EVERY_MS)
      expect(status.value).toEqual({ kind: 'reconnecting' })
      expect(view.value).toEqual(LOBBY)
      expect(dead.closed).toBe(true)
      expect(FakeSocket.opened).toHaveLength(2)

      FakeSocket.latest.accept(LOBBY)
      dead.deliver({ type: 'bye', reason: 'replaced' })
      expect(status.value).toEqual({ kind: 'open' })
    })

    it('does not wait forever for a connection that never opens', () => {
      connect()
      vi.advanceTimersByTime(3 * ALIVE_EVERY_MS)
      expect(FakeSocket.opened).toHaveLength(2)
    })

    it.each([
      ['the page is visible again', () => document.dispatchEvent(new Event('visibilitychange'))],
      ['the device is online again', () => window.dispatchEvent(new Event('online'))],
    ])('notices at once when %s, although the browser held its timers back', (_, wake) => {
      const { status } = connect()
      FakeSocket.latest.accept(LOBBY)
      vi.setSystemTime(Date.now() + ALIVE_EVERY_MS)
      wake()
      expect(FakeSocket.opened).toHaveLength(1)

      vi.setSystemTime(Date.now() + 2 * ALIVE_EVERY_MS)
      wake()
      expect(FakeSocket.opened).toHaveLength(2)
      FakeSocket.latest.accept(LOBBY)
      expect(status.value).toEqual({ kind: 'open' })
    })
  })

  it('closes with the page', () => {
    connect()
    FakeSocket.latest.accept(LOBBY)
    scope.stop()
    vi.advanceTimersByTime(60_000)
    expect(FakeSocket.latest.closed).toBe(true)
    expect(FakeSocket.opened).toHaveLength(1)
  })
})
