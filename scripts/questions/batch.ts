import { QuestionSchema, type Frame, type LatLon, type Question } from '@mapguessr/shared'
import { transaction, type DB } from '@mapguessr/server/db.ts'
import { getQuestion, insertQuestion, listQuestions, setStatus } from '@mapguessr/server/questions.ts'
import type { AskAgent } from './agents.ts'
import { blindRound, judgeBlind, UNPLAYED, type Blind, type BlindQuestion } from './blind.ts'
import { verifyBrief, writeBrief, type Checked } from './briefs.ts'
import { checkDraft, type CheckContext, type Evidence, type Finding } from './checks.ts'
import { questionId, session, type Outcome } from './run-files.ts'
import { DraftReplySchema, GuessReplySchema, VerifyReplySchema, type Draft, type Idea } from './schemas.ts'
import { shapeOf } from './variety.ts'

export interface BatchDeps {
  ask: AskAgent
  gather: (draft: Draft) => Promise<Evidence>
  archive: (url: string) => Promise<string | undefined>
  geocode: (query: string) => Promise<LatLon | null>
  /** Keeps what the blind round said about a stored question, for the gate. */
  keepBlind: (id: string, blind: Blind) => void
  db: DB
  frames: ReadonlyMap<string, Frame>
}

interface Batch {
  /** The start of its file names. */
  path: string
  /** Names the run in question ids. */
  run: string
  ideas: readonly Idea[]
}

interface Approved {
  id: string
  idea: Idea
  draft: Draft
  evidence: Evidence
  notes: string
}

/** What a stage lets through, and the ideas that end there. */
interface Stage<T> {
  passed: T[]
  ended: Outcome[]
}

const ended = (idea: Idea, end: Outcome['end'], codes: string[] = [], details: string[] = []): Outcome => ({
  idea: idea.id,
  end,
  codes,
  details,
})

const failed = (idea: Idea, end: Outcome['end'], problems: readonly Finding<string>[]): Outcome =>
  ended(
    idea,
    end,
    problems.map(({ code }) => code),
    problems.map(({ code, detail }) => `${code}: ${detail}`),
  )

/** Takes a few ideas through writing, checks, verification and the blind round into the pool. */
export async function runBatch({ path, run, ideas }: Batch, deps: BatchDeps): Promise<Outcome[]> {
  // A run that died after storing a question comes back to it here.
  const isStored = ({ id }: Idea) => getQuestion(deps.db, questionId(run, id)) !== undefined
  const batch = { path, run, ideas: ideas.filter((idea) => !isStored(idea)) }
  const written = await write(batch, deps)
  const verified = await verify(written.passed, batch, deps)
  const played = await play(verified.passed, batch, deps)
  const outcomes = [
    ...ideas.filter(isStored).map((idea) => ended(idea, 'added')),
    ...[written, verified, played].flatMap((stage) => stage.ended),
  ]
  for (const question of played.passed) {
    const problems = await store(question, deps)
    outcomes.push(problems.length ? failed(question.idea, 'failed-recheck', problems) : ended(question.idea, 'added'))
  }
  return outcomes
}

async function write({ path, ideas }: Batch, deps: BatchDeps): Promise<Stage<Checked>> {
  const reply = await session(deps.ask, {
    path: `${path}-write`,
    agent: 'question-writer',
    brief: writeBrief(ideas, deps.frames.values()),
    schema: DraftReplySchema,
  })
  const stage: Stage<Checked> = { passed: [], ended: [] }
  for (const idea of ideas) {
    const draft = reply?.drafts.find((answer) => answer.idea === idea.id)?.draft
    if (!draft) {
      const dropped = reply?.dropped.find((answer) => answer.idea === idea.id)
      stage.ended.push(dropped ? ended(idea, 'dropped', [dropped.reason]) : ended(idea, 'lost'))
      continue
    }
    const evidence = await deps.gather(draft)
    const { problems, remarks } = checkDraft(draft, evidence, contextOf(idea, deps))
    if (problems.length) stage.ended.push(failed(idea, 'failed-checks', problems))
    else stage.passed.push({ idea, draft, evidence, remarks })
  }
  return stage
}

async function verify(checked: readonly Checked[], { path, run }: Batch, deps: BatchDeps): Promise<Stage<Approved>> {
  const stage: Stage<Approved> = { passed: [], ended: [] }
  if (!checked.length) return stage
  const reply = await session(deps.ask, {
    path: `${path}-verify`,
    agent: 'question-verifier',
    brief: verifyBrief(checked, deps.frames.values()),
    schema: VerifyReplySchema,
  })
  for (const { idea, draft, evidence } of checked) {
    const verdict = reply?.verdicts.find((answer) => answer.idea === idea.id)
    if (!verdict) stage.ended.push(ended(idea, 'unjudged'))
    else if (verdict.verdict === 'reject') stage.ended.push(ended(idea, 'rejected', [verdict.reason], [verdict.notes]))
    else {
      const fixed = { ...draft, ...verdict.fixes }
      // A wider circle would only hide a position that isn't right.
      const radiusKm = Math.min(draft.radiusKm, fixed.radiusKm)
      const id = questionId(run, idea.id)
      const corrected = { ...fixed, radiusKm }
      const { problems } = checkDraft(corrected, evidence, contextOf(idea, deps))
      if (problems.length) stage.ended.push(failed(idea, 'bad-correction', problems))
      else stage.passed.push({ id, idea, draft: corrected, evidence, notes: verdict.notes })
    }
  }
  return stage
}

/** The blind round. What it measures replaces the difficulty that the writer and verifier estimated. */
async function play(approved: readonly Approved[], { path }: Batch, deps: BatchDeps): Promise<Stage<Approved>> {
  const { ask, geocode, frames, keepBlind } = deps
  const stage: Stage<Approved> = { passed: [], ended: [] }
  const questions = approved.flatMap(({ id, draft, evidence }): BlindQuestion[] => {
    const frame = frames.get(draft.frameId)
    const place = placeOf(draft, evidence)
    return frame && place ? [{ id, question: draft.question, frame, place }] : []
  })
  const results = await blindRound(questions, {
    geocode,
    forecast: (n, brief) =>
      session(ask, { path: `${path}-guess-${n}`, agent: 'question-guesser', brief, schema: GuessReplySchema }),
  })
  for (const question of approved) {
    const blind = results.get(question.id)
    const { difficulty, flaw } = blind ? judgeBlind(blind) : UNPLAYED
    if (blind) keepBlind(question.id, blind)
    if (flaw) {
      const pins = blind?.pins.map(({ name }) => name)
      stage.ended.push(ended(question.idea, 'failed-blind', [flaw], pins))
    } else {
      const { draft } = question
      stage.passed.push({ ...question, draft: { ...draft, difficulty: difficulty ?? draft.difficulty } })
    }
  }
  return stage
}

function contextOf(idea: Idea, { db, frames }: Pick<BatchDeps, 'db' | 'frames'>): CheckContext {
  return {
    frames,
    pool: listQuestions(db).filter(({ id }) => id !== idea.replaces),
    plan: { level: idea.level, shape: shapeOf(idea.turn) },
  }
}

function placeOf({ qid, radiusKm }: Draft, { facts }: Evidence): Question['place'] | undefined {
  const position = facts?.coordinates.at(0)
  if (!facts || !position) return undefined
  return { qid, label: facts.label, ...position, radiusKm }
}

/** Checks the final text and adds it, with nothing in between: other batches add questions too. */
async function store(approved: Approved, deps: BatchDeps): Promise<Finding<string>[]> {
  const { id, idea, draft, evidence, notes } = approved
  const { db, archive } = deps
  const archiveUrl = await archive(draft.source.url)
  const { problems } = checkDraft(draft, evidence, contextOf(idea, deps))
  if (problems.length) return problems

  const { qid: _qid, radiusKm: _radius, source, ...content } = draft
  const now = new Date().toISOString()
  const question = QuestionSchema.parse({
    id,
    ...content,
    place: placeOf(draft, evidence),
    sources: [{ ...source, accessed: now.slice(0, 10), ...(archiveUrl ? { archiveUrl } : {}) }],
    verification: { verifiedAt: now, notes },
  })
  transaction(db, () => {
    insertQuestion(db, question)
    if (idea.replaces) setStatus(db, idea.replaces, 'retired')
  })
  return []
}
