import { dirname, join } from 'node:path'
import { z } from 'zod'
import { runBatch, type BatchDeps } from './batch.ts'
import { saved } from './files.ts'
import { planIdeas, reworkIdeas, ReworksSchema } from './ideas.ts'
import { chunks, eachLimit } from './parallel.ts'
import { OutcomesSchema, type Outcome } from './run-files.ts'
import type { Idea } from './schemas.ts'

const MAX_AGENTS = 4
const IDEAS_PER_BATCH = 3
/** Some ideas always fail, so each round plans more than it needs. */
const IDEAS_PER_QUESTION = 1.4
const MAX_ROUNDS = 3

export const TaskSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('new'), count: z.number() }),
  z.object({ kind: z.literal('rework'), reworks: ReworksSchema }),
])
export type Task = z.infer<typeof TaskSchema>

export interface GrowRun {
  /** Its files. Everything paid for is saved here, and a second run with the same folder goes on from there. */
  dir: string
  /** Names the run in question ids. */
  name: string
  task: Task
}

/**
 * Does the task: new questions until there are enough, in at most three rounds, or one try at reworking each given one.
 * Throws a UsageLimitError when the account runs out; calling it again with the same run repeats no finished session.
 */
export async function growPool(run: GrowRun, deps: BatchDeps): Promise<void> {
  const { task } = run
  if (task.kind === 'rework') {
    await runRound(run, 1, reworkIdeas(task.reworks, deps), deps)
    return
  }
  let added = 0
  for (let round = 1; round <= MAX_ROUNDS && added < task.count; round++) {
    const count = Math.ceil((task.count - added) * IDEAS_PER_QUESTION)
    const plan = { runs: dirname(run.dir), dir: roundDir(run, round), round, count }
    const outcomes = await runRound(run, round, await planIdeas(plan, deps), deps)
    const more = outcomes.filter(({ end }) => end === 'added').length
    if (!more) return
    added += more
  }
}

const roundDir = ({ dir }: GrowRun, round: number) => join(dir, `round-${round}`)

async function runRound(run: GrowRun, round: number, ideas: readonly Idea[], deps: BatchDeps): Promise<Outcome[]> {
  const outcomes: Outcome[] = []
  const batches = chunks(ideas, IDEAS_PER_BATCH).map((batch, i) => ({
    path: join(roundDir(run, round), `batch-${String(i + 1).padStart(3, '0')}`),
    run: run.name,
    ideas: batch,
  }))
  await eachLimit(batches, MAX_AGENTS, async (batch) => {
    outcomes.push(...(await saved(`${batch.path}.result.json`, OutcomesSchema, () => runBatch(batch, deps))))
  })
  return outcomes
}
