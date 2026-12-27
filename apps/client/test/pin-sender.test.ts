import type { Pin } from '@mapguessr/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinSender } from '@/connection/pinSender.ts'

const pinAt = (lat: number): Pin => ({ lat, lon: 0, circle: null })

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

function setUp() {
  const sent: number[] = []
  return { sent, sender: createPinSender(({ lat }) => sent.push(lat)) }
}

describe('sending a moving pin', () => {
  it('sends the first position at once and then only the newest, a few times a second', () => {
    const { sent, sender } = setUp()
    for (let lat = 0; lat < 50; lat++) {
      sender.push(pinAt(lat))
      vi.advanceTimersByTime(20)
    }
    vi.advanceTimersByTime(1000)
    expect(sent[0]).toBe(0)
    expect(sent.at(-1)).toBe(49)
    expect(sent.length).toBeLessThanOrEqual(7)
  })

  it('has sent the last position when flush returns, so that a lock never counts an older one', () => {
    const { sent, sender } = setUp()
    sender.push(pinAt(1))
    sender.push(pinAt(2))
    sender.push(pinAt(3))
    sender.flush()
    expect(sent).toEqual([1, 3])
  })

  it('does not send a position twice', () => {
    const { sent, sender } = setUp()
    sender.push(pinAt(1))
    sender.flush()
    vi.advanceTimersByTime(1000)
    expect(sent).toEqual([1])
  })

  it('sends nothing after cancel', () => {
    const { sent, sender } = setUp()
    sender.push(pinAt(1))
    sender.push(pinAt(2))
    sender.cancel()
    vi.advanceTimersByTime(1000)
    expect(sent).toEqual([1])
  })
})
