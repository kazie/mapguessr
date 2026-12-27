import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { useServerClock } from '@/connection/serverClock.ts'

const HERE = 1_000_000
const SERVER_AHEAD = 5000

beforeEach(() => {
  vi.useFakeTimers({ now: HERE, toFake: ['Date', 'requestAnimationFrame', 'cancelAnimationFrame'] })
})
afterEach(() => vi.useRealTimers())

function startClock(running = ref(true)) {
  const scope = effectScope()
  const clock = scope.run(() => useServerClock(running))
  if (!clock) throw new Error('The scope had stopped')
  return { ...clock, running, stop: () => scope.stop() }
}

describe('the server clock', () => {
  it('shows the server time and moves on between views', () => {
    const { now, sync, stop } = startClock()
    sync(HERE + SERVER_AHEAD)
    expect(now.value).toBe(HERE + SERVER_AHEAD)
    vi.advanceTimersByTime(3000)
    expect(now.value).toBeGreaterThan(HERE + SERVER_AHEAD + 2900)
    expect(now.value).toBeLessThanOrEqual(HERE + SERVER_AHEAD + 3000)
    stop()
  })

  it('does not jump back when a view was slow to arrive', () => {
    const { now, sync, stop } = startClock()
    sync(HERE + SERVER_AHEAD)
    vi.setSystemTime(HERE + 2000)
    sync(HERE + SERVER_AHEAD)
    expect(now.value).toBe(HERE + SERVER_AHEAD + 2000)
    stop()
  })

  it('starts over after a reset, because the clock of this device may have been changed', () => {
    const { now, sync, reset, stop } = startClock()
    sync(HERE + SERVER_AHEAD)
    reset()
    sync(HERE - 7000)
    expect(now.value).toBe(HERE - 7000)
    stop()
  })

  it('rests while nothing on screen needs it', async () => {
    const { now, running, stop } = startClock()
    running.value = false
    await nextTick()
    const resting = now.value
    vi.advanceTimersByTime(3000)
    expect(now.value).toBe(resting)
    running.value = true
    await nextTick()
    expect(now.value).toBe(HERE + 3000)
    stop()
  })
})
