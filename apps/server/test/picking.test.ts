import { DEFAULT_SETTINGS, REGION_WEIGHTS, REGIONS, type Question, type Region } from '@mapguessr/shared'
import { beforeEach, describe, expect, it } from 'vitest'
import { openDb, type DB } from '../src/db.ts'
import { countMatching, draw, pickQuestions, type Candidate } from '../src/picking.ts'
import { insertQuestion, markSeen, setStatus } from '../src/questions.ts'
import { FRAME, keyOf, makeQuestion } from './support.ts'

let db: DB
beforeEach(() => {
  db = openDb(':memory:')
})

const add = (id: string, change: Partial<Question> = {}) => insertQuestion(db, makeQuestion(id, change))
const audience = (filters: Partial<typeof DEFAULT_SETTINGS> = {}, names: string[] = []) => ({
  settings: { ...DEFAULT_SETTINGS, ...filters },
  keys: names.map(keyOf),
  frameIds: [FRAME.id],
})
const picked = (...args: Parameters<typeof audience>) =>
  pickQuestions(db, audience(...args), 15)
    .map(({ id }) => id)
    .sort()

describe('filters', () => {
  it('match the region choice exactly', () => {
    for (const region of REGIONS) add(region, { region })
    expect(picked({ region: 'nordics' })).toEqual(['nordics'])
    expect(picked({ region: 'europe' })).toEqual(['europe', 'nordics'])
    expect(picked({ region: 'world' })).toEqual([...REGIONS].sort())
    expect(picked({ region: 'mix' })).toEqual([...REGIONS].sort())
  })

  it('go no darker than asked', () => {
    add('light')
    add('old', { tone: 'dark-history' })
    add('recent', { tone: 'dark-recent' })
    expect(picked({ darkestTone: 'light' })).toEqual(['light'])
    expect(picked({ darkestTone: 'dark-history' })).toEqual(['light', 'old'])
    expect(picked({ darkestTone: 'dark-recent' })).toEqual(['light', 'old', 'recent'])
  })

  it('match the difficulty exactly', () => {
    add('easy', { difficulty: 'easy' })
    add('hard', { difficulty: 'hard' })
    expect(picked({ difficulty: 'hard' })).toEqual(['hard'])
    expect(picked({ difficulty: 'normal' })).toEqual([])
    expect(picked({ difficulty: 'any' })).toEqual(['easy', 'hard'])
  })

  it('leave out questions that are out of rotation or have no frame', () => {
    add('fine')
    add('disputed')
    add('retired')
    add('frameless', { frameId: 'atlantis' })
    setStatus(db, 'disputed', 'disputed')
    setStatus(db, 'retired', 'retired')
    expect(picked()).toEqual(['fine'])
  })
})

describe('seen questions', () => {
  it('come only after every unseen one, whatever their region', () => {
    for (let i = 0; i < 5; i++) add(`common-${i}`, { region: 'europe' })
    add('rare', { region: 'oceans' })
    for (let i = 0; i < 5; i++) markSeen(db, keyOf('Ann'), `common-${i}`)
    for (let i = 0; i < 20; i++) expect(pickQuestions(db, audience({}, ['Ann', 'Bo']), 1)[0].id).toBe('rare')
  })

  it('come back least seen first', () => {
    for (const [id, times] of Object.entries({ thrice: 3, once: 1, twice: 2 })) {
      add(id)
      for (let i = 0; i < times; i++) markSeen(db, keyOf('Ann'), id)
    }
    expect(pickQuestions(db, audience({}, ['Ann']), 3).map(({ id }) => id)).toEqual(['once', 'twice', 'thrice'])
  })

  it('only matter when someone in the room has seen them', () => {
    add('a')
    add('b')
    markSeen(db, keyOf('Ann'), 'a')
    expect(countMatching(db, audience({}, ['Ann', 'Bo']))).toEqual({ unseen: 1, total: 2 })
    expect(countMatching(db, audience({}, ['Bo']))).toEqual({ unseen: 2, total: 2 })
  })
})

describe('drawing', () => {
  const pool = (counts: Partial<Record<Region, number>>): Candidate[] =>
    REGIONS.flatMap((region) =>
      Array.from({ length: counts[region] ?? 0 }, (_, i) => ({ id: `${region}-${i}`, region, seen: 0 })),
    )
  const share = (candidates: Candidate[], region: Region) => {
    const tries = 4000
    const hits = Array.from({ length: tries }, () => draw(candidates, REGION_WEIGHTS.mix, 1)[0].region)
    return hits.filter((hit) => hit === region).length / tries
  }

  it('never draws the same question twice, and stops when there are no more', () => {
    const drawn = draw(pool({ europe: 4, asia: 3 }), REGION_WEIGHTS.mix, 15)
    expect(new Set(drawn.map(({ id }) => id)).size).toBe(7)
    expect(drawn).toHaveLength(7)
  })

  it('follows the weights, however many questions a region has', () => {
    const everywhere = pool(Object.fromEntries(REGIONS.map((region) => [region, region === 'europe' ? 50 : 2])))
    expect(share(everywhere, 'nordics')).toBeCloseTo(0.2, 1)
    expect(share(everywhere, 'europe')).toBeCloseTo(0.26, 1)
  })

  it('shares out the part of regions without a match', () => {
    // 20 against 5.
    expect(share(pool({ nordics: 1, oceania: 1 }), 'nordics')).toBeCloseTo(0.8, 1)
  })
})
