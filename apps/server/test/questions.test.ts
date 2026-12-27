import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CATEGORIES, bboxContains, DIFFICULTIES, FRAME_LEVELS, REGIONS, TONES } from '@mapguessr/shared'
import { describe, expect, it } from 'vitest'
import { openDb } from '../src/db.ts'
import { loadFakeQuestions } from '../src/fake.ts'
import { loadFrames } from '../src/frames.ts'
import {
  addDispute,
  getQuestion,
  hasSeen,
  insertQuestion,
  listQuestions,
  markSeen,
  openDisputes,
  resolveDisputes,
  setStatus,
} from '../src/questions.ts'
import { keyOf, makeQuestion, secretOf } from './support.ts'

const dbWith = (...ids: string[]) => {
  const db = openDb(':memory:')
  for (const id of ids) insertQuestion(db, makeQuestion(id))
  return db
}

describe('the database', () => {
  it('keeps what it has when it is opened again', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mapguessr-'))
    try {
      const path = join(dir, 'new-folder', 'test.db')
      const first = openDb(path)
      insertQuestion(first, makeQuestion('a'))
      first.close()
      const second = openDb(path)
      expect(listQuestions(second)).toEqual([makeQuestion('a')])
      second.close()
    } finally {
      rmSync(dir, { recursive: true })
    }
  })

  it('refuses a question id twice', () => {
    const db = dbWith('a')
    expect(() => insertQuestion(db, makeQuestion('a'))).toThrow()
  })

  it('finds questions by id and status', () => {
    const db = dbWith('a', 'b')
    setStatus(db, 'b', 'retired')
    expect(getQuestion(db, 'b')).toEqual({ question: makeQuestion('b'), status: 'retired' })
    expect(getQuestion(db, 'c')).toBeUndefined()
    expect(listQuestions(db, 'active').map(({ id }) => id)).toEqual(['a'])
    expect(listQuestions(db).map(({ id }) => id)).toEqual(['a', 'b'])
  })

  it('never stores a browser’s key', () => {
    const db = dbWith('a')
    markSeen(db, keyOf('Ann'), 'a')
    addDispute(db, 'a', keyOf('Ann'), 'Wrong place')
    expect(hasSeen(db, keyOf('Ann'), 'a')).toBe(true)
    expect(hasSeen(db, keyOf('Bo'), 'a')).toBe(false)
    const stored = ['seen', 'disputes'].map((table) => db.prepare(`SELECT * FROM ${table}`).all())
    expect(JSON.stringify(stored)).not.toContain(secretOf('Ann'))
  })
})

describe('disputes', () => {
  it('take a question out of rotation when two different players agree', () => {
    const db = dbWith('a')
    addDispute(db, 'a', keyOf('Ann'), 'Wrong place')
    addDispute(db, 'a', keyOf('Ann'), 'Wrong place, really')
    expect(getQuestion(db, 'a')?.status).toBe('active')
    expect(openDisputes(db)).toMatchObject([{ questionId: 'a', message: 'Wrong place, really' }])
    addDispute(db, 'a', keyOf('Bo'), 'I agree')
    expect(getQuestion(db, 'a')?.status).toBe('disputed')
  })

  it('start from zero after they are resolved', () => {
    const db = dbWith('a', 'b')
    addDispute(db, 'a', keyOf('Ann'), 'Wrong place')
    addDispute(db, 'b', keyOf('Ann'), 'Wrong place')
    resolveDisputes(db, 'a', 'It is right')
    expect(openDisputes(db)).toMatchObject([{ questionId: 'b' }])
    addDispute(db, 'a', keyOf('Bo'), 'Still wrong')
    expect(getQuestion(db, 'a')?.status).toBe('active')
  })

  it('do not bring a retired question back', () => {
    const db = dbWith('a')
    setStatus(db, 'a', 'retired')
    addDispute(db, 'a', keyOf('Ann'), 'Wrong place')
    addDispute(db, 'a', keyOf('Bo'), 'Wrong place')
    expect(getQuestion(db, 'a')?.status).toBe('retired')
  })
})

describe('content/fake-questions.json', () => {
  const questions = loadFakeQuestions()
  const frames = loadFrames()

  it('covers every region, category, tone, difficulty and frame level', () => {
    expect(questions).toHaveLength(24)
    expect(new Set(questions.map(({ region }) => region))).toEqual(new Set(REGIONS))
    expect(new Set(questions.map(({ category }) => category))).toEqual(new Set(CATEGORIES))
    expect(new Set(questions.map(({ tone }) => tone))).toEqual(new Set(TONES))
    expect(new Set(questions.map(({ difficulty }) => difficulty))).toEqual(new Set(DIFFICULTIES))
    expect(new Set(questions.map(({ frameId }) => frames.get(frameId)?.level))).toEqual(new Set(FRAME_LEVELS))
  })

  it('has every place inside its frame', () => {
    const outside = questions.filter(({ frameId, place }) => {
      const frame = frames.get(frameId)
      return !frame || !bboxContains(frame.bbox, place)
    })
    expect(outside).toEqual([])
  })
})
