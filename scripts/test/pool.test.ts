import { openDb } from '@mapguessr/server/db.ts'
import { addDispute, getQuestion, insertQuestion, openDisputes, setStatus } from '@mapguessr/server/questions.ts'
import { hashKey } from '@mapguessr/server/keys.ts'
import { describe, expect, it } from 'vitest'
import { checkPool, mergeQuestions, recheck } from '../questions/pool.ts'
import { at, evidence, FRAMES, storedQuestion } from './fixtures.ts'

const question = storedQuestion()
const context = { frames: FRAMES, pool: [question] }

it('does not take a question for its own duplicate', () => expect(recheck(question, evidence(), context)).toEqual([]))

it('notices a place that Wikidata has moved', () => {
  const coordinate = at(10, 15)
  const moved = evidence({ coordinates: [coordinate], article: { url: 'https://en.wikipedia.org/wiki/X', coordinate } })
  expect(recheck(question, moved, context)).toMatchObject([{ id: 'q-0', code: 'coordinate-changed' }])
})

it('merges an export without putting anything back in play', () => {
  const db = openDb(':memory:')
  const incoming = (id: string, status: 'active' | 'disputed' | 'retired') => ({
    question: storedQuestion({ id }),
    status,
  })
  const statuses = {
    'q-played': 'active',
    'q-disputed': 'disputed',
    'q-reported': 'disputed',
    'q-gone': 'retired',
  } as const
  for (const [id, status] of Object.entries(statuses)) {
    insertQuestion(db, storedQuestion({ id }))
    setStatus(db, id, status)
  }
  addDispute(db, 'q-reported', hashKey('0'.repeat(32)), 'The goose is wrong')

  const result = mergeQuestions(db, [
    incoming('q-new', 'active'),
    incoming('q-played', 'retired'),
    incoming('q-reported', 'retired'),
    incoming('q-disputed', 'active'),
    incoming('q-gone', 'active'),
  ])
  expect(result).toEqual({ added: 1, retired: 2 })
  const statusOf = (id: string) => getQuestion(db, id)?.status
  expect(['q-new', 'q-played', 'q-reported', 'q-disputed', 'q-gone'].map(statusOf)).toEqual([
    'active',
    'retired',
    'retired',
    'disputed',
    'retired',
  ])
  expect(openDisputes(db)).toEqual([])
  db.close()
})

describe('checkPool', () => {
  const pool = (...ids: string[]) => {
    const db = openDb(':memory:')
    ids.forEach((id) => insertQuestion(db, storedQuestion({ id })))
    return db
  }
  it('does not compare a question with the retired one it replaced', async () => {
    const db = pool('q-old', 'q-new')
    setStatus(db, 'q-old', 'retired')
    expect(await checkPool(db, { frames: FRAMES, gather: async () => evidence() })).toEqual({
      checked: 1,
      unchecked: 0,
      problems: [],
    })
  })
  it('keeps what it found when a lookup fails', async () => {
    const db = pool('q-1', 'q-2')
    let lookups = 0
    const gather = async () => {
      if (++lookups === 1) throw new Error('offline')
      return evidence({ coordinates: [] })
    }
    const { checked, unchecked, problems } = await checkPool(db, { frames: FRAMES, gather })
    expect({ checked, unchecked }).toEqual({ checked: 1, unchecked: 1 })
    expect(problems.map(({ code }) => code)).toContain('no-coordinate')
  })
})
