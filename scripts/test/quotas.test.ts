import { describe, expect, it } from 'vitest'
import { planSlots, slotOf } from '../questions/quotas.ts'
import type { Slot } from '../questions/schemas.ts'
import { FRAMES, storedQuestion } from './fixtures.ts'

const count = (slots: Slot[], wanted: Partial<Slot>) =>
  slots.filter((slot) => Object.entries(wanted).every(([field, value]) => slot[field as keyof Slot] === value)).length

describe('planSlots', () => {
  it('gives the first 300 the planned mix', () => {
    const slots = planSlots([], 300)
    expect(slots).toHaveLength(300)
    expect(count(slots, { region: 'nordics' })).toBeGreaterThanOrEqual(60)
    expect(count(slots, { region: 'europe' })).toBeGreaterThanOrEqual(80)
    for (const region of ['asia', 'north-america', 'africa', 'south-america', 'oceania', 'oceans'] as const) {
      expect(count(slots, { region })).toBeGreaterThanOrEqual(15)
    }
    for (const [tone, target] of [
      ['light', 195],
      ['dark-history', 75],
      ['dark-recent', 30],
    ] as const) {
      expect(Math.abs(count(slots, { tone }) - target)).toBeLessThanOrEqual(3)
    }
    for (const [level, target] of [
      ['world', 105],
      ['continent', 45],
      ['country', 90],
      ['city', 60],
    ] as const) {
      expect(Math.abs(count(slots, { level }) - target)).toBeLessThanOrEqual(4)
    }
    for (const [category, target] of [
      ['history', 105],
      ['landmarks', 60],
      ['culture-sport', 75],
      ['odd', 60],
    ] as const) {
      expect(Math.abs(count(slots, { category }) - target)).toBeLessThanOrEqual(4)
    }
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      expect(Math.abs(count(slots, { difficulty }) - 100)).toBeLessThanOrEqual(3)
    }
  })
  it('spreads the dark questions over the regions', () => {
    const slots = planSlots([], 300)
    expect(count(slots, { region: 'nordics', tone: 'light' })).toBeLessThan(count(slots, { region: 'nordics' }))
    expect(count(slots, { region: 'africa', tone: 'dark-history' })).toBeGreaterThan(3)
  })
  it('gives the open sea no country or city', () => {
    const atSea = planSlots([], 300).filter(({ region }) => region === 'oceans')
    expect(count(atSea, { level: 'world' })).toBe(atSea.length)
  })
  it('fills what the pool lacks', () => {
    const lopsided = planSlots([], 40).filter(({ region }) => region !== 'nordics')
    const slots = planSlots(lopsided, 5)
    expect(count(slots, { region: 'nordics' })).toBe(5)
  })
  it('ends up with the same mix in small steps', () => {
    let pool: Slot[] = []
    for (let i = 0; i < 30; i++) pool = [...pool, ...planSlots(pool, 10)]
    expect(count(pool, { region: 'nordics' })).toBeGreaterThanOrEqual(60)
    expect(count(pool, { region: 'europe' })).toBeGreaterThanOrEqual(80)
  })
})

it('takes the level of a question from its frame', () => {
  expect(slotOf(storedQuestion({ frameId: 'mudville' }), FRAMES)).toEqual({
    region: 'europe',
    level: 'city',
    tone: 'light',
    difficulty: 'normal',
    category: 'odd',
  })
})
