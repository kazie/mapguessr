import { expect, it } from 'vitest'
import { describeBlind, describeMix, describeRun } from '../questions/report.ts'
import type { Outcome } from '../questions/run-files.ts'
import { FRAMES, storedQuestion } from './fixtures.ts'

const outcome = (end: Outcome['end'], ...codes: string[]): Outcome => ({
  idea: '1-1',
  end,
  codes,
  details: ['SPOILER'],
})

it('describes a run in counts', () => {
  const outcomes = [
    outcome('lost'),
    outcome('added'),
    outcome('added'),
    outcome('rejected', 'dull'),
    outcome('failed-checks', 'duplicate', 'gives-away'),
    outcome('failed-checks', 'duplicate'),
    outcome('failed-blind', 'too-easy'),
  ]
  const sessions = [
    { agent: 'question-writer', costUsd: 1 },
    { agent: 'question-writer', costUsd: 0.5 },
    { agent: 'question-verifier', costUsd: 2.5 },
  ]
  expect(describeRun(outcomes, sessions)).toEqual([
    'ideas 7 → written 6 (86%) → passed the checks 4 (67%) → approved 3 (75%) → survived the blind round 2 (67%) → added 2 (100%)',
    'lost 1',
    'failed-checks 2: duplicate 2, gives-away 1',
    'rejected 1: dull 1',
    'failed-blind 1: too-easy 1',
    'cost: $4.00, $2.00 per question (question-writer $1.50 in 2, question-verifier $2.50 in 1 sessions)',
  ])
})

it('describes a mix without a word of the questions', () => {
  const question = storedQuestion()
  const text = describeMix([question], FRAMES).join('\n')
  expect(text).toContain('europe 1 (100%/28%)')
  expect(text).toContain('level: world 1')
  for (const secret of [question.question, question.place.label, question.place.qid]) expect(text).not.toContain(secret)
})

it('describes the blind round without the guesses', () => {
  const blind = (share: number | null) => ({ pins: [{ name: 'SPOILER', people: 100, share }], agreement: 1 })
  expect(describeBlind([blind(1), blind(0.5), blind(null)])).toBe('easy 1, normal 1, not measured 1; flaws: too-easy 1')
})
