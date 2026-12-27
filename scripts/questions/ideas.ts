import { join } from 'node:path'
import type { Frame } from '@mapguessr/shared'
import type { DB } from '@mapguessr/server/db.ts'
import { getQuestion, listQuestions } from '@mapguessr/server/questions.ts'
import { z } from 'zod'
import type { AskAgent } from './agents.ts'
import { planBrief } from './briefs.ts'
import { isWider, SAME_TEXT } from './checks.ts'
import { SafeError } from './errors.ts'
import { readJson, saved } from './files.ts'
import { planSlots, slotOf } from './quotas.ts'
import { chunks } from './parallel.ts'
import { countBy } from './report.ts'
import { filesIn, session } from './run-files.ts'
import { IdeaSchema, PlanReplySchema, SlotSchema, type Idea } from './schemas.ts'
import { similarity } from './text.ts'
import { planThemes } from './variety.ts'

const IDEAS_PER_PLAN = 20

interface PlanRound {
  /** Where all runs keep their files. */
  runs: string
  dir: string
  round: number
  count: number
}

interface PlanDeps {
  ask: AskAgent
  db: DB
  frames: ReadonlyMap<string, Frame>
}

const PlannedSchema = z.object({
  /** How many questions there were, which decides where in the forms to go on. */
  poolSize: z.number(),
  slots: z.array(z.object({ slot: SlotSchema, theme: z.string() })),
})

/**
 * New ideas for what the pool lacks most. The list is kept: a run that goes on later must cut it into the same batches,
 * however much the pool has changed.
 */
export const planIdeas = (round: PlanRound, deps: PlanDeps): Promise<Idea[]> =>
  saved(join(round.dir, 'ideas.json'), z.array(IdeaSchema), () => askPlanners(round, deps))

async function askPlanners({ runs, dir, round, count }: PlanRound, { ask, db, frames }: PlanDeps): Promise<Idea[]> {
  const planned = await saved(join(dir, 'slots.json'), PlannedSchema, () => {
    const pool = listQuestions(db, 'active').map((question) => slotOf(question, frames))
    const slots = planSlots(pool, count)
    const themes = planThemes(pool, slots)
    return { poolSize: pool.length, slots: slots.map((slot, i) => ({ slot, theme: themes[i] })) }
  })
  const all = listQuestions(db)
  const existing = all.map(({ question, place }) => `${question} (${place.label})`)
  const used = countBy(listQuestions(db, 'active'), ({ frameId }) => frameId)

  const ideas: Idea[] = []
  // One after another, so that each planner sees what the ones before it chose.
  for (const [i, slots] of chunks(planned.slots, IDEAS_PER_PLAN).entries()) {
    const first = i * IDEAS_PER_PLAN
    const reply = await session(ask, {
      path: join(dir, `plan-${String(first).padStart(3, '0')}`),
      agent: 'question-planner',
      brief: planBrief({ slots, frames, used, existing, tried: subjectsTried(runs) }),
      schema: PlanReplySchema,
    })
    const chosen = new Map(withoutSurplusFame(reply?.ideas ?? []).map((idea) => [idea.slot, idea]))
    slots.forEach(({ slot }, j) => {
      const idea = chosen.get(j + 1)
      const frame = idea && frames.get(idea.frameId)
      // A writer is paid for each idea, so what can't end well stops here.
      if (!frame || isWider(frame, slot.level)) return
      if (all.some(({ question }) => similarity(question, idea.angle) >= SAME_TEXT)) return
      const { subject, place, frameId, angle, why } = idea
      const n = first + j
      ideas.push({ id: `${round}-${n + 1}`, turn: planned.poolSize + n, ...slot, subject, place, frameId, angle, why })
    })
  }
  return ideas
}

type PlannedIdea = z.infer<typeof PlanReplySchema>['ideas'][number]

/** At most half may be what every quiz fan knows already. */
export function withoutSurplusFame(ideas: readonly PlannedIdea[]): PlannedIdea[] {
  const fresh = ideas.filter(({ internetFamous }) => !internetFamous)
  const famous = ideas.filter(({ internetFamous }) => internetFamous)
  return [...fresh, ...famous.slice(0, Math.max(1, fresh.length))]
}

const TriedSchema = z.object({ value: z.object({ ideas: z.array(z.object({ subject: z.string() })) }).nullable() })

/** What every run so far has planned: a subject that failed once tends to fail again. */
const subjectsTried = (runs: string): string[] =>
  filesIn(runs, '*/round-*/plan-*.session.json').flatMap(
    (file) => readJson(file, TriedSchema).value?.ideas.map(({ subject }) => subject) ?? [],
  )

export const ReworksSchema = z.array(
  z.object({
    id: z.string(),
    /** What to change. */
    advice: z.string(),
  }),
)
export type Rework = z.infer<typeof ReworksSchema>[number]

/** Stored questions as ideas for better versions of themselves. */
export function reworkIdeas(reworks: readonly Rework[], { db, frames }: Omit<PlanDeps, 'ask'>): Idea[] {
  return reworks.map(({ id, advice }, i) => {
    const question = getQuestion(db, id)?.question
    if (!question) throw new SafeError(`Not in the pool: ${id}`)
    const { place, frameId, explanation, sources } = question
    return {
      id: `1-${i + 1}`,
      turn: i,
      replaces: id,
      ...slotOf(question, frames),
      subject: `A question we have: "${question.question}" Its source: ${sources[0].url}`,
      place: `${place.label} (${place.qid})`,
      frameId,
      angle: `Write a better version of it. What to change: ${advice}`,
      why: explanation,
    }
  })
}
