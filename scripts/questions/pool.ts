import { greatCircleKm, type Frame, type Question } from '@mapguessr/shared'
import { loadConfig } from '@mapguessr/server/config.ts'
import { openDb, transaction, type DB } from '@mapguessr/server/db.ts'
import {
  getQuestion,
  insertQuestion,
  listQuestions,
  resolveDisputes,
  setStatus,
  type QuestionStatus,
} from '@mapguessr/server/questions.ts'
import { checkDraft, toleranceKm, type Evidence } from './checks.ts'
import { SafeError } from './errors.ts'
import { eachLimit } from './parallel.ts'
import type { Draft } from './schemas.ts'

const PARALLEL_CHECKS = 4

/** The database the game itself uses. */
export const openPool = (): DB => openDb(loadConfig().dbPath)

export function requireKnown(db: DB, ids: readonly string[]): void {
  const unknown = ids.filter((id) => !getQuestion(db, id))
  if (unknown.length) throw new SafeError(`Not in the pool: ${unknown.join(', ')}`)
}

/** Sets the status of questions and closes what players reported about them. */
export const settle = (db: DB, ids: readonly string[], status: QuestionStatus, resolution: string): void =>
  transaction(db, () =>
    ids.forEach((id) => {
      setStatus(db, id, status)
      resolveDisputes(db, id, resolution)
    }),
  )

/**
 * Adds the questions this pool doesn't have, and retires the ones that were retired where they come from. It never puts
 * one back in play: this pool may have had its own reason to take it out.
 */
export function mergeQuestions(
  db: DB,
  incoming: readonly { question: Question; status: QuestionStatus }[],
): { added: number; retired: number } {
  const known = new Map(incoming.map(({ question: { id } }) => [id, getQuestion(db, id)?.status]))
  const added = incoming.filter(({ question: { id } }) => !known.get(id))
  const retired = incoming
    .filter(({ question: { id }, status }) => status === 'retired' && known.get(id) && known.get(id) !== 'retired')
    .map(({ question }) => question.id)
  transaction(db, () =>
    added.forEach(({ question, status }) => {
      insertQuestion(db, question)
      setStatus(db, question.id, status)
    }),
  )
  settle(db, retired, 'retired', 'retired')
  return { added: added.length, retired: retired.length }
}

/** A stored question as the draft it came from, so that the same checks can run on it. */
function draftOf({ place, sources: [{ url, title, publisher, quote }], ...question }: Question): Draft {
  const { category, region, difficulty, tone, frameId, explanation } = question
  return {
    question: question.question,
    ...{ category, region, difficulty, tone, frameId, explanation },
    qid: place.qid,
    radiusKm: place.radiusKm,
    source: { url, title, publisher, quote },
  }
}

export interface PoolProblem {
  id: string
  code: string
  detail: string
}

export const inPlay = (db: DB): Question[] => [...listQuestions(db, 'active'), ...listQuestions(db, 'disputed')]

interface PoolCheck {
  checked: number
  /** Their lookup failed, which says nothing about them. */
  unchecked: number
  problems: PoolProblem[]
}

/** Checks every question in play again, against its sources as they are now. */
export async function checkPool(
  db: DB,
  { frames, gather }: { frames: ReadonlyMap<string, Frame>; gather: (draft: Draft) => Promise<Evidence> },
): Promise<PoolCheck> {
  const pool = inPlay(db)
  const result: PoolCheck = { checked: 0, unchecked: 0, problems: [] }
  await eachLimit(pool, PARALLEL_CHECKS, async (question) => {
    try {
      const evidence = await gather(draftOf(question))
      result.problems.push(...recheck(question, evidence, { frames, pool }))
      result.checked++
    } catch {
      result.unchecked++
    }
  })
  return result
}

/** What is wrong with a stored question today: its sources may have changed since it was written. */
export function recheck(
  question: Question,
  evidence: Evidence,
  { frames, pool }: { frames: ReadonlyMap<string, Frame>; pool: readonly Question[] },
): PoolProblem[] {
  const others = pool.filter(({ id }) => id !== question.id)
  const problems: Omit<PoolProblem, 'id'>[] = checkDraft(draftOf(question), evidence, { frames, pool: others }).problems
  const { facts } = evidence
  const position = facts?.coordinates[0]
  const tagged = (found: Omit<PoolProblem, 'id'>[]) => found.map((problem) => ({ id: question.id, ...problem }))
  const frame = frames.get(question.frameId)
  if (!facts || !position || !frame) return tagged(problems)
  if (greatCircleKm(position, question.place) > toleranceKm(frame, question.place.radiusKm, facts)) {
    problems.push({ code: 'coordinate-changed', detail: 'Wikidata has moved the place since' })
  }
  return tagged(problems)
}
