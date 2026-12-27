import { describe, expect, it } from 'vitest'
import { mentions, similarity, wordsPresent } from '../questions/text.ts'

describe('mentions', () => {
  it('ignores case, accents and punctuation', () => {
    expect(mentions('It sank off MALMØ-harbour.', 'Malmö')).toBe(true)
  })
  it('sees through a possessive', () => expect(mentions('Sweden’s oldest', 'Sweden')).toBe(true))
  it('finds whole words only', () => {
    expect(mentions('A Parisian café', 'Paris')).toBe(false)
    expect(mentions('Anywhere', '')).toBe(false)
  })
})

it('wordsPresent accepts a name in other words, but not half a name', () => {
  expect(wordsPresent("They met at Mudville's old Olympic stadium", 'Mudville Olympic Stadium')).toBe(true)
  expect(wordsPresent('They met at the stadium', 'Mudville Olympic Stadium')).toBe(false)
})

describe('similarity', () => {
  const question = 'Where did the goose land with the election results?'
  it('is high for a rewording and low for another subject', () => {
    expect(similarity(question, 'Where had the goose landed with the election result?')).toBeGreaterThan(0.5)
    expect(similarity(question, 'Where was the first submarine cable laid?')).toBeLessThan(0.15)
  })
  it('is 1 for the same words', () => expect(similarity(question, question.toUpperCase())).toBe(1))
})
