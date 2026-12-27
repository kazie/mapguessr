import { revealTimeline } from '@mapguessr/shared'
import { describe, expect, it } from 'vitest'
import { PIN_FALL_MS, revealProgress } from '@/map/revealProgress.ts'

describe('revealProgress', () => {
  it('starts with an empty map', () => {
    expect(revealProgress(0, 4)).toEqual({ stage: 'travel', dropped: 0, landed: 0, lines: 0 })
  })

  it('goes through its stages in step with the timeline', () => {
    const { pinsAt, truthAt, pointsAt, end } = revealTimeline(4)
    const stages = [pinsAt - 1, pinsAt, truthAt, pointsAt, end].map((moment) => revealProgress(moment, 4).stage)
    expect(stages).toEqual(['travel', 'pins', 'truth', 'points', 'done'])
  })

  it('drops the pins one by one, and lands each when its fall is over', () => {
    const { pinsAt, pinEach, truthAt } = revealTimeline(4)
    expect(revealProgress(pinsAt, 4)).toMatchObject({ dropped: 1, landed: 0 })
    expect(revealProgress(pinsAt + PIN_FALL_MS, 4)).toMatchObject({ dropped: 1, landed: 1 })
    expect(revealProgress(pinsAt + pinEach, 4)).toMatchObject({ dropped: 2, landed: 1 })
    const landed = [0.9, 1.9, 2.9].map((pin) => revealProgress(pinsAt + pin * pinEach, 4).landed)
    expect(landed).toEqual([1, 2, 3])
    expect(revealProgress(truthAt, 4).landed).toBe(4)
  })

  it('draws the lines only after the true place has landed, and never backwards', () => {
    const { truthAt, pointsAt } = revealTimeline(3)
    expect(revealProgress(truthAt, 3).lines).toBe(0)
    const moments = Array.from({ length: 50 }, (_, i) => truthAt + (i / 49) * (pointsAt - truthAt))
    const lines = moments.map((moment) => revealProgress(moment, 3).lines)
    expect(lines).toEqual([...lines].sort((a, b) => a - b))
    expect(lines.at(-1)).toBe(1)
  })

  it.each([0, 1, 30])('shows everything to someone who joins %i pins late', (pins) => {
    expect(revealProgress(1e9, pins)).toEqual({ stage: 'done', dropped: pins, landed: pins, lines: 1 })
  })
})
