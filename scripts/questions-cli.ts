/**
 * pnpm q stats                     the pool in numbers
 * pnpm q check                     check every question in play again, against its sources as they are now
 * pnpm q gate [count] [--apply]    let fresh players and reviewers judge the newest questions; --apply retires the weak
 * pnpm q disputes                  count what players object to
 * pnpm q retire <id>…              take questions out of play and close their disputes
 * pnpm q restore <id>…             put them back and close their disputes
 * pnpm q export <file>             write the whole pool to a file
 * pnpm q import <file>             add what an export has that the pool hasn't, and retire what it has retired
 *
 * The terminal never shows a question. What holds content goes to a file, and the command says which.
 */
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { QuestionSchema } from '@mapguessr/shared'
import type { DB } from '@mapguessr/server/db.ts'
import { loadFrames } from '@mapguessr/server/frames.ts'
import {
  getQuestion,
  listQuestions,
  openDisputes,
  setStatus,
  STATUSES,
  type QuestionStatus,
} from '@mapguessr/server/questions.ts'
import { z } from 'zod'
import { claudeAgents } from './questions/agents.ts'
import { exitOnSignals, positiveInteger, runCommand, timestamp } from './questions/cli.ts'
import { SafeError } from './questions/errors.ts'
import { gatherEvidence } from './questions/evidence.ts'
import { readJson, writeJson } from './questions/files.ts'
import { reviewQuestions, type Verdict } from './questions/gate.ts'
import { geocode } from './questions/geocode.ts'
import type { Rework } from './questions/ideas.ts'
import { workDir } from './questions/paths.ts'
import { checkPool, mergeQuestions, openPool, requireKnown, settle } from './questions/pool.ts'
import { byCount, countBy, describeBlind, describeMix, percent } from './questions/report.ts'

const GATE_BATCH = 30
const SPOILERS = 'It holds spoilers.'

function stats(db: DB): number {
  const active = listQuestions(db, 'active')
  const [disputed, retired] = [listQuestions(db, 'disputed').length, listQuestions(db, 'retired').length]
  console.log(`${active.length} active, ${disputed} disputed, ${retired} retired`)
  if (active.length) console.log(`Per value: count (share/target)\n${describeMix(active, loadFrames()).join('\n')}`)
  return 0
}

async function check(db: DB): Promise<number> {
  const { checked, unchecked, problems } = await checkPool(db, { frames: loadFrames(), gather: gatherEvidence })
  const affected = new Set(problems.map(({ id }) => id)).size
  console.log(`${checked} questions checked, ${affected} with problems`)
  if (unchecked) console.log(`${unchecked} could not be checked, because a lookup failed: run it again`)
  if (!affected) return unchecked ? 1 : 0
  console.log(byCount(countBy(problems, ({ code }) => code)))
  const file = join(workDir(), 'check.json')
  writeJson(file, problems)
  console.log(`Details: ${file}. ${SPOILERS}`)
  return 1
}

async function gate(db: DB, count: number, apply: boolean): Promise<number> {
  exitOnSignals()
  const newest = listQuestions(db, 'active')
    .sort((a, b) => b.verification.verifiedAt.localeCompare(a.verification.verifiedAt))
    .slice(0, count)
  if (!newest.length) throw new SafeError('The pool has no active questions')
  const deps = { ask: claudeAgents(), geocode, frames: loadFrames(), dir: join(workDir(), 'gate') }
  const { verdicts, unscored, costUsd } = await reviewQuestions(newest, deps)
  const weak = verdicts.filter(({ good }) => !good)
  const good = verdicts.length - weak.length
  console.log(`good: ${good} of ${verdicts.length} (${percent(good, verdicts.length)}), cost $${costUsd.toFixed(2)}`)
  if (unscored) console.log(`${unscored} got no score; run the command again to score them`)
  console.log(`blind round: ${describeBlind(verdicts.map(({ blind }) => blind))}`)
  if (!weak.length) return 0
  console.log(`weaknesses of the rest: ${byCount(countBy(weak.flatMap(({ codes }) => codes)))}`)
  if (apply) retireWeak(db, weak)
  return 0
}

/** Takes them out of play and saves how to turn those with a good story into better questions. */
function retireWeak(db: DB, weak: readonly Verdict[]): void {
  weak.forEach(({ id }) => setStatus(db, id, 'retired'))
  console.log(`${weak.length} retired`)
  const reworks = weak.flatMap(({ id, rework }): Rework[] => (rework ? [{ id, advice: rework }] : []))
  if (!reworks.length) return
  const file = join(workDir(), `rework-${timestamp()}.json`)
  writeJson(file, reworks)
  console.log(`${reworks.length} have a good story: \`pnpm grow --rework ${file}\`. ${SPOILERS}`)
}

function disputes(db: DB): number {
  const open = openDisputes(db)
  console.log(`${open.length} open disputes about ${new Set(open.map(({ questionId }) => questionId)).size} questions`)
  if (!open.length) return 0
  const file = join(workDir(), 'disputes.json')
  writeJson(
    file,
    open.map((dispute) => ({ ...dispute, ...getQuestion(db, dispute.questionId) })),
  )
  console.log(`Details: ${file}. ${SPOILERS}`)
  return 0
}

function changeStatus(db: DB, ids: string[], status: QuestionStatus, resolution: string): number {
  if (!ids.length) throw new SafeError('Give the ids of the questions')
  requireKnown(db, ids)
  settle(db, ids, status, resolution)
  console.log(`${ids.length} ${resolution}`)
  return 0
}

const ExportSchema = z.array(z.object({ question: QuestionSchema, status: z.enum(STATUSES) }))

function filePath(argument: string | undefined): string {
  if (!argument) throw new SafeError('Give the file as an argument')
  return resolve(argument)
}

function exportPool(db: DB, file: string): number {
  const all = listQuestions(db).flatMap(({ id }) => getQuestion(db, id) ?? [])
  writeJson(file, all)
  console.log(`${all.length} questions written to ${file}. ${SPOILERS}`)
  return 0
}

function importPool(db: DB, file: string): number {
  const { added, retired } = mergeQuestions(db, readJson(file, ExportSchema))
  console.log(`${added} questions added, ${retired} retired`)
  return 0
}

interface Arguments {
  args: string[]
  apply: boolean
}

const COMMANDS: Record<string, (db: DB, given: Arguments) => number | Promise<number>> = {
  stats,
  check,
  gate: (db, { args: [count], apply }) =>
    gate(db, count ? positiveInteger(count, 'The number of questions') : GATE_BATCH, apply),
  disputes,
  retire: (db, { args }) => changeStatus(db, args, 'retired', 'retired'),
  restore: (db, { args }) => changeStatus(db, args, 'active', 'restored'),
  export: (db, { args: [file] }) => exportPool(db, filePath(file)),
  import: (db, { args: [file] }) => importPool(db, filePath(file)),
}

await runCommand(async () => {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { apply: { type: 'boolean' } } })
  const [command = '', ...args] = positionals
  const run = COMMANDS[command]
  if (!run) throw new SafeError(`Use one of: ${Object.keys(COMMANDS).join(', ')}`)
  return run(openPool(), { args, apply: values.apply ?? false })
})
