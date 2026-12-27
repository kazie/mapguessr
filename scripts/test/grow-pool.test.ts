import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Frame, LatLon } from '@mapguessr/shared'
import { openDb, type DB } from '@mapguessr/server/db.ts'
import { getQuestion, insertQuestion, listQuestions } from '@mapguessr/server/questions.ts'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { AgentName, AskAgent } from '../questions/agents.ts'
import type { BatchDeps } from '../questions/batch.ts'
import { UsageLimitError } from '../questions/errors.ts'
import { growPool, type Task } from '../questions/grow-pool.ts'
import { questionId, readOutcomes, readSessions } from '../questions/run-files.ts'
import type { Draft } from '../questions/schemas.ts'
import { at, draft, evidence, fakeAgents, forecastMudville, storedQuestion, tempDir } from './fixtures.ts'

/** Every map shows everywhere, so that a draft fits whatever level its slot has. */
const FRAMES: ReadonlyMap<string, Frame> = new Map(
  (['world', 'continent', 'country', 'city'] as const).map((level) => [
    level,
    { id: level, name: `Freedonia`, level, bbox: [-180, -90, 180, 90] },
  ]),
)

const WORDS = ['goose', 'zeppelin', 'baker', 'violin', 'submarine', 'cactus', 'judge', 'tunnel', 'cheese', 'piano']
const uniqueDraft = (n: number, frameId: string): Draft =>
  draft({
    question: `Where in Freedonia did the ${WORDS[n % 10]} ${WORDS[(n * 7 + 3) % 10]} number ${n} end up?`,
    qid: `Q${n + 1}`,
    frameId,
  })

/** What the planner suggests for every idea. */
const ANGLE = 'Where in Freedonia is the finest angle?'

type Judge = (idea: string) => object
const approve: Judge = (idea) => ({
  ...{ idea, verdict: 'approve', tighterFrame: 'none', whyNotTighter: 'There is none' },
  ...{ fixes: {}, notes: 'Read the page.' },
})
const reject: Judge = (idea) => ({ idea, verdict: 'reject', reason: 'dull', notes: 'A shrug.' })

let dir: string
let db: DB
let calls: AgentName[]

/** Plays all agents. Each idea becomes a draft of its own unless `write` says otherwise. */
function crew({
  write = uniqueDraft,
  judge = approve,
  plan = (level) => level,
}: { write?: (n: number, frameId: string) => Draft; judge?: Judge; plan?: (level: string) => string } = {}): AskAgent {
  let written = 0
  const agents = fakeAgents({
    'question-planner': (brief) => ({
      ideas: [...brief.matchAll(/^(\d+)\. .*?map (\w+)/gm)].map(([, slot, level]) => ({
        ...{ slot: Number(slot), frameId: plan(level), internetFamous: false },
        ...{ subject: 'A subject', place: 'A place', angle: ANGLE, why: 'A reason' },
      })),
    }),
    'question-writer': (brief) => ({
      drafts: [...brief.matchAll(/^## Idea (\S+)\n.*\nFrame: (\w+)/gm)].map(([, idea, frameId]) => ({
        idea,
        draft: write(written++, frameId),
      })),
      dropped: [],
    }),
    'question-verifier': (brief) => ({
      verdicts: [...brief.matchAll(/^## Draft (\S+)$/gm)].map(([, idea]) => judge(idea)),
    }),
    'question-guesser': forecastMudville,
  })
  return (agent, brief, schema) => {
    calls.push(agent)
    return agents(agent, brief, schema)
  }
}

const deps = (ask: AskAgent, changes: Partial<BatchDeps> = {}): BatchDeps => ({
  ask,
  // Far enough apart that only the wording can make a duplicate.
  gather: async ({ qid }) => {
    const place = positionOf(qid)
    return evidence({
      qid,
      coordinates: [place],
      article: { url: 'https://en.wikipedia.org/wiki/X', coordinate: place },
    })
  },
  archive: async () => undefined,
  geocode: async () => null,
  keepBlind: () => {},
  db,
  frames: FRAMES,
  ...changes,
})
const positionOf = (qid: string): LatLon => at(55, (Number(qid.slice(1)) * 3) % 180)
const run = (task: Task, dependencies: BatchDeps) =>
  growPool({ dir: join(dir, 'run'), name: 'run', task }, dependencies)
const grow = (count: number, dependencies: BatchDeps) => run({ kind: 'new', count }, dependencies)
const ends = () => readOutcomes(join(dir, 'run')).map(({ end }) => end)

beforeEach(() => {
  dir = tempDir()
  db = openDb(':memory:')
  calls = []
})
afterEach(() => db.close())

describe('growPool', () => {
  it('adds what passes every stage, with coordinates from the evidence', async () => {
    const archiveUrl = 'https://web.archive.org/web/20270101120000/https://example.org/goose'
    await grow(3, deps(crew(), { archive: async () => archiveUrl }))
    expect(listQuestions(db, 'active').length).toBeGreaterThanOrEqual(3)
    expect(getQuestion(db, questionId('run', '1-1'))?.question).toMatchObject({
      place: { qid: 'Q1', label: 'Leaning Silo', lat: 55, lon: 3, radiusKm: 0.1 },
      sources: [{ archiveUrl, quote: draft().source.quote }],
      verification: { notes: 'Read the page.' },
    })
  })
  it('gives ids that say nothing about the question', async () => {
    await grow(1, deps(crew()))
    for (const { id } of listQuestions(db)) expect(id).toMatch(/^q-[0-9a-f]{12}$/)
  })
  it('spends nothing on verifying drafts that fail the checks', async () => {
    await grow(1, deps(crew({ write: () => draft({ frameId: 'atlantis' }) })))
    expect(new Set(ends())).toEqual(new Set(['failed-checks']))
    expect(calls).not.toContain('question-verifier')
  })
  it('applies corrections and checks the result again', async () => {
    const judge: Judge = (idea) => ({
      ...approve(idea),
      fixes:
        idea === '1-1'
          ? { tone: 'dark-history', radiusKm: 5 }
          : { question: 'Where did the goose land?', frameId: 'city' },
    })
    await grow(1, deps(crew({ judge })))
    expect(getQuestion(db, questionId('run', '1-1'))?.question.tone).toBe('dark-history')
    // A wider circle would hide a wrong position.
    expect(getQuestion(db, questionId('run', '1-1'))?.question.place.radiusKm).toBe(0.1)
    expect(readOutcomes(join(dir, 'run'))).toContainEqual(
      expect.objectContaining({
        idea: '1-2',
        end: 'bad-correction',
        codes: expect.arrayContaining(['frame-not-named']),
      }),
    )
  })
  it('reports a correction to a map that does not exist', async () => {
    const judge: Judge = (idea) => ({ ...approve(idea), fixes: { frameId: 'atlantis' } })
    await grow(1, deps(crew({ judge })))
    expect(readOutcomes(join(dir, 'run'))).toMatchObject([
      { end: 'bad-correction', codes: ['unknown-frame'] },
      { end: 'bad-correction', codes: ['unknown-frame'] },
    ])
    expect(calls).not.toContain('question-guesser')
  })
  it('pays no writer for an idea that exists', async () => {
    insertQuestion(db, storedQuestion({ id: 'q-old', question: ANGLE }))
    await grow(3, deps(crew()))
    expect(calls).toEqual(['question-planner'])
  })
  it('pays no writer for an idea on a wider map than its slot', async () => {
    await grow(1, deps(crew({ plan: () => 'world', judge: reject })))
    const planned = await readFile(join(dir, 'run', 'round-1', 'slots.json'), 'utf8')
    expect(ends()).toHaveLength(planned.match(/"level": "world"/g)?.length ?? 0)
    expect(planned.match(/"level"/g)?.length).toBeGreaterThan(ends().length)
  })
  it('keeps two drafts of the same question from both getting in', async () => {
    await grow(1, deps(crew({ write: (_, frameId) => uniqueDraft(0, frameId) })))
    expect(listQuestions(db)).toHaveLength(1)
    expect(ends()).toContain('failed-recheck')
  })
  it('makes up for rejects in a later round', async () => {
    let judged = 0
    await grow(3, deps(crew({ judge: (idea) => (judged++ < 4 ? reject(idea) : approve(idea)) })))
    expect(calls.filter((agent) => agent === 'question-planner')).toHaveLength(2)
    expect(listQuestions(db).length).toBeGreaterThanOrEqual(3)
  })
  it('gives up when a round adds nothing', async () => {
    await grow(3, deps(crew({ judge: reject })))
    expect(calls.filter((agent) => agent === 'question-planner')).toHaveLength(1)
  })
})

describe('the blind round', () => {
  it('sets the difficulty to what players showed, and keeps the result', async () => {
    const kept: string[] = []
    const far = async () => at(-40, -100)
    await grow(1, deps(crew(), { geocode: far, keepBlind: (id) => kept.push(id) }))
    expect(listQuestions(db).map(({ difficulty }) => difficulty)).toEqual(['hard', 'hard'])
    expect(kept.toSorted()).toEqual(
      listQuestions(db)
        .map(({ id }) => id)
        .toSorted(),
    )
  })
  it('keeps out what everybody knows', async () => {
    await grow(
      1,
      deps(crew({ write: (_, frameId) => uniqueDraft(0, frameId) }), { geocode: async () => positionOf('Q1') }),
    )
    expect(readOutcomes(join(dir, 'run'))[0]).toMatchObject({ end: 'failed-blind', codes: ['too-easy'] })
    expect(listQuestions(db)).toHaveLength(0)
  })
})

describe('reworking', () => {
  const old = storedQuestion({ id: 'q-old', frameId: 'world' })
  const task: Task = { kind: 'rework', reworks: [{ id: 'q-old', advice: 'Use the map of the country' }] }
  const statusOf = (id: string) => getQuestion(db, id)?.status
  beforeEach(() => insertQuestion(db, old))

  it('replaces the old question, however alike the new one is', async () => {
    await run(task, deps(crew({ write: () => draft() })))
    expect(statusOf('q-old')).toBe('retired')
    expect(listQuestions(db, 'active')).toMatchObject([{ id: questionId('run', '1-1') }])
  })
  it('keeps the old question when the new one fails, and tries once', async () => {
    await run(task, deps(crew({ judge: reject })))
    expect(statusOf('q-old')).toBe('active')
    expect(calls).toEqual(['question-writer', 'question-verifier'])
  })
})

describe('an interrupted run', () => {
  const limitAt = (ask: AskAgent, stop: number): AskAgent => {
    let n = 0
    return (agent, brief, schema) => {
      if (++n >= stop) throw new UsageLimitError('Claude usage limit reached')
      return ask(agent, brief, schema)
    }
  }
  it.each([1, 2, 4, 5, 8, 12, 16])('repeats no paid session when session %i hits the limit', async (stop) => {
    const agents = crew()
    await expect(grow(6, deps(limitAt(agents, stop)))).rejects.toThrow(UsageLimitError)
    expect(readSessions(join(dir, 'run'))).toHaveLength(stop - 1)

    await grow(6, deps(agents))
    const sessions = readSessions(join(dir, 'run'))
    expect(calls).toHaveLength(sessions.length)
    expect(listQuestions(db)).toHaveLength(ends().filter((end) => end === 'added').length)
    expect(listQuestions(db).length).toBeGreaterThanOrEqual(6)
  })
  it('keeps its list of ideas, though a stored question now looks like one of them', async () => {
    const agents = crew({
      write: (n, frameId) => ({ ...uniqueDraft(n, frameId), ...(n === 0 ? { question: ANGLE } : {}) }),
    })
    await expect(grow(6, deps(limitAt(agents, 16)))).rejects.toThrow(UsageLimitError)
    expect(listQuestions(db).map(({ question }) => question)).toContain(ANGLE)
    await grow(6, deps(agents))
    const ideas = readOutcomes(join(dir, 'run')).map(({ idea }) => idea)
    expect(ideas.toSorted()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `1-${n}`))
  })
  it('goes on in the round where it stopped', async () => {
    const agents = crew({
      judge: (idea) => (['1-1', '2-1'].includes(idea) || idea.startsWith('3-') ? approve(idea) : reject(idea)),
    })
    const limited: AskAgent = (agent, brief, schema) => {
      if (brief.includes('## Idea 3-')) throw new UsageLimitError('Claude usage limit reached')
      return agents(agent, brief, schema)
    }
    await expect(grow(3, deps(limited))).rejects.toThrow(UsageLimitError)
    expect(listQuestions(db)).toHaveLength(2)
    await grow(3, deps(agents))
    expect(listQuestions(db).length).toBeGreaterThanOrEqual(3)
  })
  it('recognises questions stored just before the crash', async () => {
    const agents = crew()
    let archived = 0
    const crash = async () => {
      if (++archived === 2) throw new Error('power cut')
      return undefined
    }
    await expect(grow(1, deps(agents, { archive: crash }))).rejects.toThrow('power cut')
    expect(listQuestions(db)).toHaveLength(1)
    await grow(1, deps(agents))
    expect(ends()).toEqual(['added', 'added'])
    expect(listQuestions(db)).toHaveLength(2)
  })
})
