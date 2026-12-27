/**
 * pnpm grow <count>          plan, write, check and verify this many new questions
 * pnpm grow --rework <file>  write better versions of the stored questions in a file from `pnpm q gate --apply`
 * pnpm grow --resume         go on with the newest unfinished run
 *
 * Prints counts, costs and reason codes only. Everything with answers in it stays in the work folder.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { parseArgs } from 'node:util'
import type { DB } from '@mapguessr/server/db.ts'
import { loadFrames } from '@mapguessr/server/frames.ts'
import { getQuestion } from '@mapguessr/server/questions.ts'
import { claudeAgents } from './questions/agents.ts'
import { archivePage } from './questions/archive.ts'
import { exitOnSignals, positiveInteger, runCommand, timestamp } from './questions/cli.ts'
import { SafeError, UsageLimitError } from './questions/errors.ts'
import { gatherEvidence } from './questions/evidence.ts'
import { readJson, writeJson } from './questions/files.ts'
import { keepBlind } from './questions/gate.ts'
import { geocode } from './questions/geocode.ts'
import { ReworksSchema } from './questions/ideas.ts'
import { growPool, TaskSchema, type GrowRun, type Task } from './questions/grow-pool.ts'
import { oneAtATime } from './questions/parallel.ts'
import { workDir } from './questions/paths.ts'
import { openPool, requireKnown } from './questions/pool.ts'
import { describeMix, describeRun } from './questions/report.ts'
import { filesIn, questionId, readOutcomes, readSessions } from './questions/run-files.ts'

const USAGE_LIMIT_EXIT = 3

const runFile = (dir: string) => join(dir, 'run.json')
/** A finished run has this file, with the report it printed. */
const reportFile = (dir: string) => join(dir, 'report.json')

const unfinishedRuns = (): string[] =>
  filesIn(workDir(), '*/run.json')
    .map(dirname)
    .filter((dir) => !existsSync(reportFile(dir)))

function startRun(task: Task): GrowRun {
  const name = timestamp()
  const dir = join(workDir(), name)
  writeJson(runFile(dir), task)
  return { dir, name, task }
}

function resumeRun(): GrowRun {
  const dir = unfinishedRuns().at(-1)
  if (!dir) throw new SafeError('There is no unfinished run')
  return { dir, name: basename(dir), task: readJson(runFile(dir), TaskSchema) }
}

function taskFrom(count: string | undefined, reworkFile: string | undefined, db: DB): Task {
  if (reworkFile) {
    const reworks = readJson(reworkFile, ReworksSchema)
    requireKnown(
      db,
      reworks.map(({ id }) => id),
    )
    return { kind: 'rework', reworks }
  }
  return { kind: 'new', count: positiveInteger(count, 'The number of questions') }
}

const describeTask = (task: Task): string =>
  task.kind === 'new' ? `${task.count} new questions` : `${task.reworks.length} questions to rework`

/** Two processes on one run would pay for the same sessions twice. */
function claim(dir: string): void {
  const file = join(dir, 'pid')
  if (existsSync(file) && isRunning(Number(readFileSync(file, 'utf8')))) {
    throw new SafeError(`Run ${basename(dir)} is still going in process ${readFileSync(file, 'utf8')}`)
  }
  writeFileSync(file, String(process.pid))
}

function isRunning(pid: number): boolean {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}

await runCommand(async () => {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { resume: { type: 'boolean' }, rework: { type: 'string' } },
  })
  exitOnSignals()
  const ask = claudeAgents()
  const db = openPool()
  const frames = loadFrames()

  const unfinished = unfinishedRuns().length
  const run = values.resume ? resumeRun() : startRun(taskFrom(positionals[0], values.rework, db))
  claim(run.dir)
  if (unfinished && !values.resume) console.log(`Note: ${unfinished} unfinished run(s) wait for \`pnpm grow --resume\``)
  console.log(`Run ${run.name}: ${describeTask(run.task)}, billed to ${process.env.CLAUDE_CONFIG_DIR}`)

  const started = Date.now()
  let limit: UsageLimitError | undefined
  try {
    await growPool(run, {
      ask,
      gather: gatherEvidence,
      archive: oneAtATime(archivePage),
      geocode,
      keepBlind: keepBlind(join(workDir(), 'gate')),
      db,
      frames,
    })
  } catch (error) {
    if (!(error instanceof UsageLimitError)) throw error
    limit = error
  }

  const outcomes = readOutcomes(run.dir)
  const added = outcomes
    .filter(({ end }) => end === 'added')
    .flatMap(({ idea }) => getQuestion(db, questionId(run.name, idea))?.question ?? [])
  const lines = [
    ...describeRun(outcomes, readSessions(run.dir)),
    ...describeMix(added, frames),
    `time: ${((Date.now() - started) / 60_000).toFixed(1)} min`,
  ]
  console.log(lines.join('\n'))
  if (limit) {
    console.log(`STOPPED: ${limit.message}. Go on with \`pnpm grow --resume\``)
    return USAGE_LIMIT_EXIT
  }
  writeJson(reportFile(run.dir), lines)
  return 0
})
