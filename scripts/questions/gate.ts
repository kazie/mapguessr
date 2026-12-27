import { hash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Frame, LatLon, Question } from '@mapguessr/shared'
import { z } from 'zod'
import type { AgentName, AskAgent } from './agents.ts'
import { BlindSchema, blindRound, judgeBlind, type Blind } from './blind.ts'
import { readBrief, reviewBrief, type Reviewed } from './briefs.ts'
import { readJson, writeJson } from './files.ts'
import { chunks, eachLimit } from './parallel.ts'
import { GuessReplySchema, ReadReplySchema, ReviewReplySchema, ScoreSchema, WEAKNESSES } from './schemas.ts'

const PER_SESSION = 12
const MAX_PARALLEL = 2

const PlacedScoreSchema = ScoreSchema.extend({
  /** Ranked in the last quarter of its group. */
  trailing: z.boolean(),
})
export type PlacedScore = z.infer<typeof PlacedScoreSchema>

/** Fun enough to be one of ten in a game, and fair enough that nobody objects. */
export function isGood({ fun, fair, weaknesses, trailing }: PlacedScore): boolean {
  if (weaknesses.some((code) => WEAKNESSES[code].fatal)) return false
  return fun >= (trailing ? 4 : 3) && fair >= 3 && fun + fair >= 7
}

interface GateDeps {
  ask: AskAgent
  geocode: (query: string) => Promise<LatLon | null>
  frames: ReadonlyMap<string, Frame>
  /** Where scores are kept, so that a second look at an unchanged question is free. */
  dir: string
}

export interface Verdict {
  id: string
  good: boolean
  codes: string[]
  /** How to save a good story. Holds question content. */
  rework: string | null
  blind: Blind
}

interface GateResult {
  verdicts: Verdict[]
  /** Questions that the forecasts or the reviewer left out. */
  unscored: number
  costUsd: number
}

const blindFile = (dir: string, id: string) => join(dir, `blind-${id}.json`)
export const keepBlind =
  (dir: string) =>
  (id: string, blind: Blind): void =>
    writeJson(blindFile(dir, id), blind)

/**
 * Judges questions with sessions that had no part in writing them: forecasts of where players pin, a reader who doesn't
 * know the answers, and a reviewer who sees all of it and ranks them.
 */
export async function reviewQuestions(questions: readonly Question[], deps: GateDeps): Promise<GateResult> {
  const { dir, frames, geocode } = deps
  let costUsd = 0
  const ask = async <T>(agent: AgentName, brief: string, schema: z.ZodType<T>): Promise<T | null> => {
    const reply = await deps.ask(agent, brief, schema)
    costUsd += reply.costUsd
    return reply.value
  }

  const reviewed = questions.flatMap((question) => toReviewed(question, frames))
  const scoreFile = (question: Reviewed) =>
    join(dir, `score-${hash('sha256', JSON.stringify(question)).slice(0, 24)}.json`)
  const fresh = reviewed.filter((question) => !existsSync(scoreFile(question)))

  await eachLimit(chunks(fresh, PER_SESSION), MAX_PARALLEL, async (questions) => {
    const unplayed = questions.filter(({ id }) => !existsSync(blindFile(dir, id)))
    if (unplayed.length) {
      const forecast = (_: number, brief: string) => ask('question-guesser', brief, GuessReplySchema)
      const results = await blindRound(unplayed, { forecast, geocode })
      results.forEach((blind, id) => keepBlind(dir)(id, blind))
    }
    const group = questions.filter(({ id }) => existsSync(blindFile(dir, id)))
    if (!group.length) return
    const read = await ask('question-reader', readBrief(group), ReadReplySchema)
    const inputs = group.map((question) => ({
      question,
      blind: readJson(blindFile(dir, question.id), BlindSchema),
      reading: read?.readings.find(({ id }) => id === question.id) ?? null,
    }))
    const review = await ask('question-reviewer', reviewBrief(inputs, frames.values()), ReviewReplySchema)
    const ranking = review?.ranking ?? []
    ranking.forEach((score, place) => {
      const question = group.find(({ id }) => id === score.id)
      const trailing = place >= ranking.length - Math.floor(ranking.length / 4)
      if (question) writeJson(scoreFile(question), { ...score, trailing } satisfies PlacedScore)
    })
  })

  const verdicts = reviewed
    .filter((question) => existsSync(scoreFile(question)))
    .map((question): Verdict => {
      const score = readJson(scoreFile(question), PlacedScoreSchema)
      const blind = readJson(blindFile(dir, question.id), BlindSchema)
      const { flaw } = judgeBlind(blind)
      const good = isGood(score) && !flaw
      const codes = [...score.weaknesses, ...(flaw ? [flaw] : [])]
      return { id: question.id, good, codes, rework: good ? null : score.rework, blind }
    })
  return { verdicts, unscored: questions.length - verdicts.length, costUsd }
}

/** Nothing when its frame is no longer in the catalogue. */
function toReviewed(question: Question, frames: ReadonlyMap<string, Frame>): Reviewed[] {
  const { id, difficulty, tone, explanation, place, frameId } = question
  const frame = frames.get(frameId)
  return frame ? [{ id, question: question.question, frame, place, explanation, difficulty, tone }] : []
}
