import type { Difficulty, Frame } from '@mapguessr/shared'
import type { Blind, BlindQuestion } from './blind.ts'
import type { Evidence, Finding, RemarkCode } from './checks.ts'
import {
  keysOf,
  READER_WEAKNESSES,
  WEAKNESSES,
  type Draft,
  type Idea,
  type Reading,
  type Slot,
  type Weakness,
} from './schemas.ts'
import type { PlaceFacts } from './wikidata.ts'
import { shapeOf } from './variety.ts'

export interface Checked {
  idea: Idea
  draft: Draft
  evidence: Evidence
  remarks: Finding<RemarkCode>[]
}

const json = (value: unknown) => JSON.stringify(value, null, 2)
const list = (lines: readonly string[]) => (lines.length ? lines.map((line) => `- ${line}`).join('\n') : '(none)')
const tags = ({ region, level, tone, difficulty, category }: Slot) =>
  `region ${region}, map ${level}, tone ${tone}, difficulty ${difficulty}, category ${category}`

const frameList = (frames: Iterable<Frame>) => list(Array.from(frames, (f) => `${f.id}: ${f.name} (${f.level})`))

interface PlanInput {
  slots: readonly { slot: Slot; theme: string }[]
  frames: ReadonlyMap<string, Frame>
  /** How many questions use each frame. */
  used: Readonly<Record<string, number>>
  existing: readonly string[]
  tried: readonly string[]
}

export function planBrief({ slots, frames, used, existing, tried }: PlanInput): string {
  const levels = new Set(slots.map(({ slot }) => slot.level))
  const choices = [...frames.values()].filter(({ level }) => levels.has(level))
  return `Find a subject for each of these ${slots.length} slots.

${slots.map(({ slot, theme }, i) => `${i + 1}. ${tags(slot)}. Theme: ${theme}`).join('\n')}

Maps to choose from, with how many questions each has. Prefer those with few:
${list(choices.map(({ id, name, level }) => `${id}: ${name} (${level}), ${used[id] ?? 0}`))}

Existing questions, with their answers:
${list(existing)}

Subjects tried before, used or not:
${list(tried)}`
}

export function writeBrief(ideas: readonly Idea[], frames: Iterable<Frame>): string {
  return `Source and write these ${ideas.length} ideas.

${ideas.map(ideaSection).join('\n\n')}

# Frames

${frameList(frames)}`
}

const ideaSection = (idea: Idea) => `## Idea ${idea.id}
Aim: ${tags(idea)}
Frame: ${idea.frameId}, or a tighter one
Shape: ${shapeOf(idea.turn).brief}
Subject: ${idea.subject}
Place: ${idea.place}
Angle: ${idea.angle}
Reveal: ${idea.why}`

/** What an agent may know about an item: everything but where exactly it is. */
export function describePlace(facts: PlaceFacts): string {
  return list([
    `${facts.qid}: ${facts.label} (${facts.description || 'no description'})`,
    `also called: ${facts.names.slice(1, 9).join(', ') || 'nothing else'}`,
    `is a: ${facts.kinds.join(', ') || 'unknown'}`,
    `lies in: ${[...facts.within, ...facts.countries.map(({ label }) => label)].join(', ') || 'unknown'}`,
    ...(facts.areaKm2 === null ? [] : [`area: ${facts.areaKm2.toPrecision(3)} km²`]),
    ...(facts.article ? [`article: ${facts.article.url}`] : []),
  ])
}

export function verifyBrief(checked: readonly Checked[], frames: Iterable<Frame>): string {
  return `Judge these ${checked.length} drafts. Each needs a verdict.

${checked.map(verifySection).join('\n\n')}

# Frames

${frameList(frames)}`
}

function verifySection({ idea, draft, evidence: { facts, page }, remarks }: Checked): string {
  return `## Draft ${idea.id}

Question: ${draft.question}

The draft in full:
${json(draft)}

Planned: ${tags(idea)}
Shape asked for: ${shapeOf(idea.turn).brief}

The item:
${facts ? describePlace(facts) : '(none)'}

The page around the quote:
${page.kind === 'read' ? page.excerpt : page.why}

Remarks from the scripts:
${list(remarks.map(({ code, detail }) => `${code}: ${detail}`))}`
}

const asPlayersSee = (questions: readonly BlindQuestion[]) =>
  questions.map(({ id, question, frame }) => ({ id, question, map: frame.name }))

export const guessBrief = (questions: readonly BlindQuestion[]): string =>
  `Where do a hundred colleagues put their pins? Forecast all ${questions.length}.\n\n${json(asPlayersSee(questions))}`

const weaknessList = (codes: readonly Weakness[]) =>
  list(
    codes.map((code) => `${code}: ${WEAKNESSES[code].meaning}${WEAKNESSES[code].fatal ? ' (fails the question)' : ''}`),
  )

export const readBrief = (questions: readonly BlindQuestion[]): string =>
  `Read these ${questions.length} questions as the players will. Each needs a reading.\n\n${json(asPlayersSee(questions))}\n\n# Weaknesses\n\n${weaknessList(READER_WEAKNESSES)}`

export interface Reviewed extends BlindQuestion {
  explanation: string
  difficulty: Difficulty
  tone: Slot['tone']
}

interface ReviewInput {
  question: Reviewed
  blind: Blind
  /** Null when the reader left it out. */
  reading: Reading | null
}

export const reviewBrief = (inputs: readonly ReviewInput[], frames: Iterable<Frame>): string =>
  `Rank these ${inputs.length} questions, the best first. Each appears once.\n\n${json(
    inputs.map(({ question: { id, question, frame, place, explanation, difficulty, tone }, blind, reading }) => ({
      ...{ id, question, map: frame.name, difficulty, tone, answer: place.label, explanation },
      forecast: blind.pins.map(({ name, people, share }) => ({
        ...{ name, people },
        percentOfPoints: share === null ? 'unknown' : Math.round(share * 100),
      })),
      reading: reading && { talk: reading.talk, weaknesses: reading.weaknesses },
    })),
  )}

# Weaknesses

${weaknessList(keysOf(WEAKNESSES))}

# Maps there are

${frameList(frames)}`
