import {
  CATEGORIES,
  DIFFICULTIES,
  FRAME_LEVELS,
  PlaceSchema,
  QuestionSchema,
  REGIONS,
  SourceSchema,
  TONES,
} from '@mapguessr/shared'
import { z } from 'zod'
import { LONGEST_QUESTION } from './variety.ts'

/** What a question should be about, as far as the balance of the pool is concerned. */
export const SlotSchema = z.object({
  region: z.enum(REGIONS),
  /** Of the frame: how wide the map is. */
  level: z.enum(FRAME_LEVELS),
  tone: z.enum(TONES),
  difficulty: z.enum(DIFFICULTIES),
  category: z.enum(CATEGORIES),
})
export type Slot = z.infer<typeof SlotSchema>

export const IdeaSchema = SlotSchema.extend({
  id: z.string(),
  /** Decides the form and length of the question. */
  turn: z.number(),
  subject: z.string(),
  place: z.string(),
  frameId: z.string(),
  angle: z.string(),
  why: z.string(),
  /** The stored question that this one is a better version of. */
  replaces: z.string().optional(),
})
export type Idea = z.infer<typeof IdeaSchema>

export const PlanReplySchema = z.strictObject({
  ideas: z.array(
    z.strictObject({
      slot: z.int().describe('The number of the slot this idea fills'),
      subject: z.string().describe('What happened or what it is, with names'),
      place: z.string().describe('The spot, by name'),
      frameId: z.string().describe('The map it opens on, from the list'),
      angle: z.string().describe('The question, roughly as a player would hear it'),
      why: z.string().describe('What people will guess, and why the truth surprises them'),
      internetFamous: z.boolean().describe('It turns up in lists of amazing facts, or most quiz fans know it'),
    }),
  ),
})

const question = QuestionSchema.shape

/** A question as a model writes it: everything but the coordinates, which a script adds. */
const DraftSchema = z.strictObject({
  question: question.question.max(LONGEST_QUESTION),
  category: question.category,
  region: question.region,
  difficulty: question.difficulty,
  tone: question.tone,
  frameId: question.frameId,
  qid: PlaceSchema.shape.qid,
  radiusKm: PlaceSchema.shape.radiusKm,
  explanation: question.explanation.max(320),
  source: SourceSchema.pick({ url: true, title: true, publisher: true, quote: true }).strict(),
})
export type Draft = z.infer<typeof DraftSchema>

const DROP_REASONS = ['no-source', 'no-usable-item', 'not-true', 'dull', 'gives-away', 'too-costly'] as const

const ideaId = z.string().describe('The id of the idea, as given')

export const DraftReplySchema = z.strictObject({
  drafts: z.array(z.strictObject({ idea: ideaId, draft: DraftSchema })),
  dropped: z.array(z.strictObject({ idea: ideaId, reason: z.enum(DROP_REASONS) })),
})

const REJECT_REASONS = [
  'wrong-place',
  'not-true',
  'weak-source',
  'disputed-or-moved',
  'ambiguous',
  'gives-away',
  'frame',
  'frame-too-wide',
  'not-reasonable',
  'dull',
  'tasteless',
  'duplicate',
  'banned-example',
] as const

const FixesSchema = DraftSchema.omit({ qid: true, source: true }).partial()

export const VerifyReplySchema = z.strictObject({
  verdicts: z.array(
    z.discriminatedUnion('verdict', [
      z.strictObject({
        idea: ideaId,
        verdict: z.literal('approve'),
        tighterFrame: z
          .string()
          .describe('The id of the best tighter frame, or "none" when no listed frame is tighter'),
        whyNotTighter: z.string().describe('Why the question is worse on that frame'),
        fixes: FixesSchema.describe('Only the fields to change'),
        notes: z.string().max(2000),
      }),
      z.strictObject({
        idea: ideaId,
        verdict: z.literal('reject'),
        reason: z.enum(REJECT_REASONS),
        notes: z.string().max(2000),
      }),
    ]),
  ),
})

export const GuessReplySchema = z.strictObject({
  forecasts: z.array(
    z.strictObject({
      id: z.string(),
      pins: z.array(
        z.strictObject({
          place: z.string().describe('A town; on the map of a city a district, square or sight'),
          area: z.string().describe('The country; on the map of a city that city'),
          people: z.number().describe('How many of the hundred'),
        }),
      ),
    }),
  ),
})
export type GuessReply = z.infer<typeof GuessReplySchema>

/** `Object.keys`, for records whose keys are all known. */
export const keysOf = <K extends string>(record: Record<K, unknown>) => Object.keys(record) as K[]

interface WeaknessRule {
  meaning: string
  /** Enough to fail a question, however much fun it is. */
  fatal?: true
  /** Can't be judged without the answer or the list of maps, so the reader isn't asked. */
  needsAnswer?: true
}

const describeWeaknesses = <K extends string>(rules: Readonly<Record<K, WeaknessRule>>) => rules

/** What can be wrong with a finished question. The briefs of the gate explain these to the agents. */
export const WEAKNESSES = describeWeaknesses({
  dull: { meaning: 'nobody would care about the answer' },
  'pure-recall': { meaning: 'you know it or you do not' },
  'nothing-to-reason-with': { meaning: 'no clue narrows it down' },
  unclear: { meaning: 'people would ask what is meant' },
  ambiguous: { meaning: 'more than one place fits', fatal: true },
  'gives-away': { meaning: 'the text practically says where it is', fatal: true },
  'wrong-frame': { meaning: "the map shows more than the text says, or doesn't suit it", fatal: true },
  'frame-too-wide': {
    meaning:
      'a closer map is on the list, most of the players would name the country at once, and that alone gives nearly ' +
      'all the points',
    fatal: true,
    needsAnswer: true,
  },
  'wrong-difficulty': { meaning: 'much easier or harder than its tag says', needsAnswer: true },
  'wrong-tone': { meaning: 'darker or lighter than its tag says, or told in the wrong tone', needsAnswer: true },
  tasteless: { meaning: 'it would embarrass the host', fatal: true },
  'doubtful-fact': { meaning: 'something in it is probably not true', fatal: true, needsAnswer: true },
})
export type Weakness = keyof typeof WEAKNESSES
export const READER_WEAKNESSES = keysOf(WEAKNESSES).filter((code) => !WEAKNESSES[code].needsAnswer)

const score = z.int().min(1).max(5)

export const ReadReplySchema = z.strictObject({
  readings: z.array(
    z.strictObject({
      id: z.string(),
      talk: z.string().describe('What they would argue about, or why they would not'),
      weaknesses: z.array(z.enum(READER_WEAKNESSES)),
    }),
  ),
})
export type Reading = z.infer<typeof ReadReplySchema>['readings'][number]

export const ScoreSchema = z.strictObject({
  id: z.string(),
  fun: score,
  fair: score,
  weaknesses: z.array(z.enum(keysOf(WEAKNESSES))),
  rework: z.string().nullable().describe('For a weak question with a good story: what to change. Otherwise null'),
})
export type Score = z.infer<typeof ScoreSchema>

export const ReviewReplySchema = z.strictObject({
  ranking: z.array(ScoreSchema).describe('Every question once, the best first'),
})
