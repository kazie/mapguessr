import { z } from 'zod'
import { FRAME_LEVELS } from './frame.ts'
import { DISPUTE_MAX, DISPUTE_MIN, KEY_RE, NAME_MAX } from './protocol.ts'
import { CATEGORIES, DIFFICULTIES, REGIONS, TONES } from './question.ts'
import { CIRCLES } from './scoring.ts'
import { BREAK_SECONDS, GUESS_SECONDS, MODES, REGION_CHOICES, ROUND_OPTIONS } from './settings.ts'

// Every schema is in this module, and the other ones only take types from it: that keeps Zod out of the client's bundle.

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD')
const slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'kebab-case')

/** What the map opens on. It may only show what the question's text already says. */
export const FrameSchema = z.object({
  id: slug,
  name: z.string().min(1),
  level: z.enum(FRAME_LEVELS),
  bbox: z
    .tuple([
      z.number().min(-180).max(180),
      z.number().min(-90).max(90),
      z.number().max(540),
      z.number().min(-90).max(90),
    ])
    .refine(([w, s, e, n]) => w < e && e - w <= 360 && s < n, 'west < east and south < north')
    .readonly(),
})
export type Frame = z.infer<typeof FrameSchema>

/** Coordinates always come from Wikidata through a script, never from a language model. */
export const PlaceSchema = z.object({
  qid: z.string().regex(/^Q[1-9]\d*$/),
  label: z.string().min(1).max(200),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  /** A guess this close counts as spot on: a battlefield or a city isn't one point. */
  radiusKm: z.number().min(0).max(1000),
})
export type Place = z.infer<typeof PlaceSchema>

export const SourceSchema = z.object({
  url: z.url({ protocol: /^https?$/ }),
  title: z.string().min(1).max(300),
  publisher: z.string().min(1).max(200),
  /** Verbatim from the page; it names the place. */
  quote: z.string().min(5).max(1500),
  accessed: date,
  archiveUrl: z
    .url()
    .regex(/^https:\/\/web\.archive\.org\/web\/\d{8,14}\//)
    .optional(),
})
export type Source = z.infer<typeof SourceSchema>

export const QuestionSchema = z.object({
  id: slug.max(80),
  question: z.string().min(10).max(240),
  category: z.enum(CATEGORIES),
  region: z.enum(REGIONS),
  difficulty: z.enum(DIFFICULTIES),
  tone: z.enum(TONES),
  frameId: slug,
  place: PlaceSchema,
  /** Shown at the reveal. */
  explanation: z.string().min(10).max(600),
  sources: z.array(SourceSchema).min(1),
  verification: z.object({ verifiedAt: z.iso.datetime(), notes: z.string().max(2000) }),
})
export type Question = z.infer<typeof QuestionSchema>

export const SettingsSchema = z.object({
  mode: z.enum(MODES),
  rounds: z.literal(ROUND_OPTIONS),
  guessSec: z.literal(GUESS_SECONDS),
  /** Break after each reveal; null waits until the host taps Next. Hosted games always wait. */
  breakSec: z.literal(BREAK_SECONDS).nullable(),
  region: z.enum(REGION_CHOICES),
  darkestTone: z.enum(TONES),
  difficulty: z.enum(['any', ...DIFFICULTIES]),
  doubleFinal: z.boolean(),
  speedBonus: z.boolean(),
  circles: z.boolean(),
  globe: z.boolean(),
})
export type Settings = z.infer<typeof SettingsSchema>

const name = z
  .string()
  .transform((s) => s.replace(/\s+/g, ' ').trim())
  .pipe(z.string().min(1).max(NAME_MAX))

export const ClientMessageSchema = z.discriminatedUnion('type', [
  /** `play` also covers the host; `screen` only watches (a TV). */
  z.discriminatedUnion('as', [
    z.object({ type: z.literal('hello'), as: z.literal('play'), key: z.string().regex(KEY_RE) }),
    z.object({ type: z.literal('hello'), as: z.literal('screen') }),
  ]),
  /** Take a seat, or change your name in the lobby. */
  z.object({ type: z.literal('join'), name }),
  z.object({ type: z.literal('leave') }),
  z.object({
    type: z.literal('pin'),
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
    circle: z.enum(CIRCLES).nullable(),
  }),
  z.object({ type: z.literal('lock') }),
  // Host only
  /** Only what changes: a whole set could undo a change that is still on its way. */
  z.object({ type: z.literal('settings'), settings: SettingsSchema.partial() }),
  z.object({ type: z.literal('kick'), playerId: z.string() }),
  z.object({ type: z.literal('start') }),
  /** Hosted games: show the map. */
  z.object({ type: z.literal('open-map') }),
  /** Hosted games: start the final countdown by hand. */
  z.object({ type: z.literal('hurry') }),
  /** After a reveal's animation: the next question, or the final screen. */
  z.object({ type: z.literal('next') }),
  z.object({ type: z.literal('to-lobby') }),
])
export type ClientMessage = z.infer<typeof ClientMessageSchema>

/** `POST /api/questions/:id/disputes` */
export const DisputeSchema = z.object({
  key: z.string().regex(KEY_RE),
  message: z.string().trim().min(DISPUTE_MIN).max(DISPUTE_MAX),
})
