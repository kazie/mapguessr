import { QuestionSchema, type Question } from '@mapguessr/shared'
import { z } from 'zod'
import { transaction, type DB } from './db.ts'
import type { KeyHash } from './keys.ts'

export const STATUSES = ['active', 'disputed', 'retired'] as const
export type QuestionStatus = (typeof STATUSES)[number]

/** This many different players take a question out of rotation. */
const DISPUTES_TO_PAUSE = 2

const jsonOf = <T>(schema: z.ZodType<T>) =>
  z
    .string()
    .transform((text): unknown => JSON.parse(text))
    .pipe(schema)
const QuestionRow = z.object({ data: jsonOf(QuestionSchema), status: z.enum(STATUSES) })
const CountRow = z.object({ n: z.number() })

/** Throws when the id is taken. */
export function insertQuestion(db: DB, q: Question): void {
  db.prepare('INSERT INTO questions (id, data) VALUES (?, ?)').run(q.id, JSON.stringify(q))
}

export function getQuestion(db: DB, id: string): { question: Question; status: QuestionStatus } | undefined {
  const row = db.prepare('SELECT data, status FROM questions WHERE id = ?').get(id)
  if (!row) return undefined
  const { data, status } = QuestionRow.parse(row)
  return { question: data, status }
}

export function listQuestions(db: DB, status?: QuestionStatus): Question[] {
  const rows = status
    ? db.prepare('SELECT data, status FROM questions WHERE status = ? ORDER BY rowid').all(status)
    : db.prepare('SELECT data, status FROM questions ORDER BY rowid').all()
  return rows.map((row) => QuestionRow.parse(row).data)
}

export function setStatus(db: DB, id: string, status: QuestionStatus): void {
  db.prepare('UPDATE questions SET status = ? WHERE id = ?').run(status, id)
}

/** Call it for every browser that is shown a question, once per showing. */
export function markSeen(db: DB, key: KeyHash, questionId: string): void {
  db.prepare(
    `INSERT INTO seen (key_hash, question_id) VALUES (?, ?)
     ON CONFLICT DO UPDATE SET times = times + 1`,
  ).run(key, questionId)
}

export function hasSeen(db: DB, key: KeyHash, questionId: string): boolean {
  return db.prepare('SELECT 1 FROM seen WHERE key_hash = ? AND question_id = ?').get(key, questionId) !== undefined
}

/** A player's newer message replaces their open one. Enough players take the question out of rotation. */
export function addDispute(db: DB, questionId: string, key: KeyHash, message: string): void {
  transaction(db, () => {
    db.prepare(
      `INSERT INTO disputes (question_id, key_hash, message) VALUES (?, ?, ?)
       ON CONFLICT (question_id, key_hash) WHERE resolved_at IS NULL DO UPDATE SET message = excluded.message`,
    ).run(questionId, key, message)
    const { n } = CountRow.parse(
      db.prepare('SELECT count(*) AS n FROM disputes WHERE question_id = ? AND resolved_at IS NULL').get(questionId),
    )
    if (n >= DISPUTES_TO_PAUSE)
      db.prepare(`UPDATE questions SET status = 'disputed' WHERE id = ? AND status = 'active'`).run(questionId)
  })
}

const DisputeRow = z.object({ id: z.number(), questionId: z.string(), message: z.string(), at: z.string() })

export function openDisputes(db: DB): z.infer<typeof DisputeRow>[] {
  return db
    .prepare('SELECT id, question_id AS questionId, message, at FROM disputes WHERE resolved_at IS NULL ORDER BY id')
    .all()
    .map((row) => DisputeRow.parse(row))
}

/** Closes them; the question's status is `setStatus`'s job. */
export function resolveDisputes(db: DB, questionId: string, resolution: string): void {
  db.prepare(
    `UPDATE disputes SET resolution = ?, resolved_at = strftime('%Y-%m-%dT%H:%M:%fZ')
     WHERE question_id = ? AND resolved_at IS NULL`,
  ).run(resolution, questionId)
}
