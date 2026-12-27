import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { checkRoom } from '@/lib/api.ts'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('a request', () => {
  it('ends with a message when no answer comes', async () => {
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      const controller = new AbortController()
      setTimeout(() => controller.abort(), ms)
      return controller.signal
    })
    const never: typeof fetch = (_, init) =>
      new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('Aborted'))))
    vi.stubGlobal('fetch', never)

    const problem = checkRoom('ABCD')
    await vi.advanceTimersByTimeAsync(30_000)
    expect(await problem).toContain('could not be reached')
  })
})
