import type { Question } from '@mapguessr/shared'
import { beforeEach, expect, it } from 'vitest'
import { isGood, keepBlind, reviewQuestions, type PlacedScore } from '../questions/gate.ts'
import type { Score } from '../questions/schemas.ts'
import { at, tempDir, fakeAgents, forecastMudville, FRAMES, storedQuestion } from './fixtures.ts'

let dir: string
let reviewed: string[]
let forecasts: number
beforeEach(() => {
  dir = tempDir()
  reviewed = []
  forecasts = 0
})

const idsIn = (brief: string) => [...brief.matchAll(/"id": "(q-\d+)"/g)].map(([, id]) => id)

const agents = (score: (id: string) => Partial<Score> | null = () => ({})) =>
  fakeAgents({
    'question-guesser': (brief) => {
      forecasts++
      return forecastMudville(brief)
    },
    'question-reader': (brief) => ({
      readings: idsIn(brief).map((id) => ({ id, talk: 'Geese', weaknesses: [] })),
    }),
    'question-reviewer': (brief) => {
      const ids = idsIn(brief)
      reviewed.push(...ids)
      return {
        ranking: ids.flatMap((id) => {
          const changes = score(id)
          return changes ? { id, fun: 4, fair: 5, weaknesses: [], rework: null, ...changes } : []
        }),
      }
    },
  })
const questions = (n: number): Question[] => Array.from({ length: n }, (_, i) => storedQuestion({ id: `q-${i}` }))
const review = (batch: Question[], ask = agents(), geocode = async () => at(40, 15)) =>
  reviewQuestions(batch, { ask, geocode, frames: FRAMES, dir })

it('judges every question', async () => {
  const { verdicts, unscored, costUsd } = await review(questions(25))
  expect(verdicts.filter(({ good }) => good)).toHaveLength(25)
  expect(unscored).toBe(0)
  expect(costUsd).toBe(3 * 5)
})
it('pays once for a question, until it changes', async () => {
  const [first, second] = questions(2)
  await review([first, second])
  await review([first, { ...second, explanation: 'Another explanation altogether.' }])
  expect(reviewed).toEqual(['q-0', 'q-1', 'q-1'])
})
it('uses the blind round from when the question was made', async () => {
  keepBlind(dir)('q-0', { pins: [{ name: 'Mudville', people: 100, share: 0.5 }], agreement: 1 })
  await review(questions(1))
  expect(forecasts).toBe(0)
})
it('fails what every player would know, whatever the reviewer says', async () => {
  const { verdicts } = await review(questions(1), agents(), async () => at(55, 15))
  expect(verdicts).toMatchObject([{ good: false, codes: ['too-easy'] }])
})
it('leaves a question without a forecast for the next time', async () => {
  const silent = fakeAgents({ 'question-guesser': () => ({ forecasts: [] }) })
  expect(await review(questions(1), silent)).toMatchObject({ verdicts: [], unscored: 1 })
  expect(await review(questions(1))).toMatchObject({ unscored: 0 })
})
it('says how to save a good story', async () => {
  const rework = 'Use the map of Freedonia'
  const { verdicts } = await review(
    questions(2),
    agents((id) => ({ rework, weaknesses: id === 'q-0' ? ['frame-too-wide'] : [] })),
  )
  expect(verdicts).toMatchObject([
    { good: false, codes: ['frame-too-wide'], rework },
    { good: true, rework: null },
  ])
})
it('asks more of the last quarter', async () => {
  const { verdicts } = await review(
    questions(4),
    agents(() => ({ fun: 3, fair: 5 })),
  )
  expect(verdicts.map(({ good }) => good)).toEqual([true, true, true, false])
})
it('counts what a reviewer left out and asks again next time', async () => {
  const forgetful = agents((id) => (id === 'q-1' ? null : {}))
  expect(await review(questions(3), forgetful)).toMatchObject({ unscored: 1 })
  expect(await review(questions(3))).toMatchObject({ unscored: 0 })
  expect(reviewed.filter((id) => id === 'q-1')).toHaveLength(2)
})
it('wants a question to be both fun and fair', () => {
  const score = (fun: number, fair: number, weaknesses: PlacedScore['weaknesses'] = []) =>
    isGood({ id: 'q-1', fun, fair, weaknesses, rework: null, trailing: false })
  expect([score(4, 3), score(3, 4), score(5, 5, ['pure-recall'])]).toEqual([true, true, true])
  expect([score(3, 3), score(2, 5), score(5, 2), score(5, 5, ['gives-away'])]).toEqual([false, false, false, false])
})
