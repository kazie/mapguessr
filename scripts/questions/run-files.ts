import { hash } from 'node:crypto'
import { globSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import type { AgentName, AskAgent } from './agents.ts'
import { readJson, saved } from './files.ts'

/** What a run keeps in its folder: every paid session and what became of every idea. */

/** Where an idea ended, in the order of the pipeline. */
export const ENDS = [
  'lost',
  'dropped',
  'failed-checks',
  'unjudged',
  'rejected',
  'bad-correction',
  'failed-blind',
  'failed-recheck',
  'added',
] as const

export const OutcomesSchema = z.array(
  z.object({
    idea: z.string(),
    end: z.enum(ENDS),
    codes: z.array(z.string()),
    /** For debugging. Holds question content. */
    details: z.array(z.string()),
  }),
)
export type Outcome = z.infer<typeof OutcomesSchema>[number]

const SessionSchema = z.object({ agent: z.string(), costUsd: z.number() })
export type Session = z.infer<typeof SessionSchema>

export const filesIn = (dir: string, pattern: string): string[] =>
  globSync(pattern, { cwd: dir })
    .sort()
    .map((file) => join(dir, file))

export const readOutcomes = (dir: string): Outcome[] =>
  filesIn(dir, 'round-*/*.result.json').flatMap((file) => readJson(file, OutcomesSchema))

export const readSessions = (dir: string): Session[] =>
  filesIn(dir, 'round-*/*.session.json').map((file) => readJson(file, SessionSchema))

/** Ids can reach players before the reveal, so they say nothing. The same idea always gets the same one. */
export const questionId = (run: string, idea: string): string => `q-${hash('sha256', `${run}/${idea}`).slice(0, 12)}`

interface SessionRequest<T> {
  /** Its file, without the extension. */
  path: string
  agent: AgentName
  brief: string
  schema: z.ZodType<T>
}

/** One paid session. Its reply is saved, so it is never paid for twice. */
export async function session<T>(ask: AskAgent, { path, agent, brief, schema }: SessionRequest<T>): Promise<T | null> {
  const reply = z.object({ ...SessionSchema.shape, value: schema.nullable() })
  const { value } = await saved(`${path}.session.json`, reply, async () => ({
    agent,
    ...(await ask(agent, brief, schema)),
  }))
  return value
}
