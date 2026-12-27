import { describe, expect, it } from 'vitest'
import type { Slot } from '../questions/schemas.ts'
import { planThemes, shapeOf, wordingCounts } from '../questions/variety.ts'

const slot = (changes: Partial<Slot> = {}): Slot => ({
  ...{ region: 'europe', level: 'country', tone: 'light', difficulty: 'easy', category: 'odd' },
  ...changes,
})

describe('planThemes', () => {
  it('goes on where the pool stopped', () => {
    const [first, second, third] = planThemes([], [slot(), slot(), slot()])
    expect(new Set([first, second, third]).size).toBe(3)
    expect(planThemes([slot(), slot()], [slot()])).toEqual([third])
  })
  it('has many deaths in at most one of ten questions', () => {
    const tones = ['light', 'light', 'light', 'dark-history', 'dark-recent', 'light', 'light'] as const
    const slots = Array.from({ length: 70 }, (_, i) => slot({ tone: tones[i % tones.length] }))
    expect(planThemes([], slots).filter((theme) => theme.includes('many dead')).length).toBeLessThanOrEqual(7)
  })
})

describe('shapeOf', () => {
  const texts = {
    ask: 'Which island let a goose vote?',
    thing: 'The silo that a goose chose still leans. Where is that farm?',
    bare: 'A goose delivered the election result. Where?',
  }
  const fitting = (text: string) => [0, 1, 2, 3].filter((n) => shapeOf(n).fits(text))

  it('tells the forms apart', () => {
    expect([texts.ask, texts.thing, texts.bare].map(fitting)).toEqual([[0], [1, 3], [2]])
  })
  it('wants a third short', () => {
    const long = `Which island let a goose vote ${'very '.repeat(15)}often?`
    expect([0, 4, 8].map((n) => shapeOf(n).fits(long))).toEqual([false, true, true])
  })
  it('counts how a set reads', () => {
    expect(wordingCounts([...Object.values(texts), 'x'.repeat(131)])).toEqual({
      'under 100 characters': 3,
      'over 130': 1,
      'bare "Where?"': 1,
      'ask first': 1,
    })
  })
})
