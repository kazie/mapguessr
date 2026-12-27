import {
  decayKm,
  greatCircleKm,
  MAX_POINTS,
  scoreGuess,
  type Difficulty,
  type Frame,
  type LatLon,
  type Place,
} from '@mapguessr/shared'
import { z } from 'zod'
import { guessBrief } from './briefs.ts'
import { eachLimit } from './parallel.ts'
import type { GuessReply } from './schemas.ts'

/**
 * Before a question counts, a few sessions see only its text and the name of its map, and say where a hundred
 * colleagues would put their pins. They are asked about others because a model knows nearly every answer itself. A map
 * service finds the places they name, so no model gives a coordinate here either.
 */

const FORECASTS = 3

const PinSchema = z.object({
  name: z.string(),
  /** Of a hundred, in one forecast. */
  people: z.number(),
  /** The share of full points this pin gets. Null when the map service doesn't know the place. */
  share: z.number().nullable(),
})
export const BlindSchema = z.object({
  pins: z.array(PinSchema),
  /** The share of points the pins would get as each other's answers: 1 when all agree, 0 when all are far apart. */
  agreement: z.number(),
})
export type Blind = z.infer<typeof BlindSchema>

export interface BlindQuestion {
  id: string
  question: string
  frame: Frame
  place: Place
}

interface NamedPin {
  name: string
  people: number
  position: LatLon | null
}

/** The mean of `values`, each counted as often as its weight says. */
function weightedMean(values: readonly { value: number; weight: number }[]): number {
  const total = values.reduce((sum, { weight }) => sum + weight, 0)
  return total ? values.reduce((sum, { value, weight }) => sum + value * weight, 0) / total : 0
}

export function scorePins(pins: readonly NamedPin[], { place, frame }: Pick<BlindQuestion, 'place' | 'frame'>): Blind {
  const decay = decayKm(frame)
  const shareOf = (guess: LatLon) =>
    scoreGuess({ guess, place, decayKm: decay, timeLeft: null, circle: null, multiplier: 1 }).points.base / MAX_POINTS
  const placed = pins.flatMap(({ people, position }) => (position ? [{ people, position }] : []))
  const pairs = placed.flatMap((a) =>
    placed.map((b) => ({
      value: Math.exp(-greatCircleKm(a.position, b.position) / decay),
      weight: a.people * b.people,
    })),
  )
  return {
    pins: pins.map(({ name, people, position }) => ({ name, people, share: position && shareOf(position) })),
    agreement: weightedMean(pairs),
  }
}

/** The share of points a mixed group would get on average. Null when the map knows too few of their places. */
function expectedShare({ pins }: Blind): number | null {
  const people = pins.reduce((sum, pin) => sum + pin.people, 0)
  const placed = pins.flatMap(({ share, people: weight }) => (share === null ? [] : [{ value: share, weight }]))
  const known = placed.reduce((sum, { weight }) => sum + weight, 0)
  return known > 0 && known >= people / 2 ? weightedMean(placed) : null
}

/** Set by hand on the first forty questions, against the judgement of an independent critic. */
const TOO_EASY = 0.8
const EASY = 0.65
const NORMAL = 0.42
const NOWHERE_NEAR = 0.15
const SCATTERED = 0.25

interface BlindVerdict {
  /** Null when it couldn't be measured. */
  difficulty: Difficulty | null
  flaw: 'too-easy' | 'pure-luck' | null
}

/** For a question that nothing was measured about. */
export const UNPLAYED: BlindVerdict = { difficulty: null, flaw: null }

export function judgeBlind(blind: Blind): BlindVerdict {
  const expected = expectedShare(blind)
  if (expected === null) return UNPLAYED
  if (expected >= TOO_EASY) return { difficulty: 'easy', flaw: 'too-easy' }
  // Far off together means that the clues mislead, which makes a good reveal. Far off and apart means no clues.
  const flaw = expected < NOWHERE_NEAR && blind.agreement < SCATTERED ? 'pure-luck' : null
  return { difficulty: expected >= EASY ? 'easy' : expected >= NORMAL ? 'normal' : 'hard', flaw }
}

interface BlindDeps {
  /** Starts the nth forecast. */
  forecast: (n: number, brief: string) => Promise<GuessReply | null>
  geocode: (query: string) => Promise<LatLon | null>
}

/** Leaves out what no forecast answered. */
export async function blindRound(
  questions: readonly BlindQuestion[],
  { forecast, geocode }: BlindDeps,
): Promise<Map<string, Blind>> {
  if (!questions.length) return new Map()
  const brief = guessBrief(questions)
  const replies: (GuessReply | null)[] = []
  await eachLimit([...Array(FORECASTS).keys()], FORECASTS, async (n) => {
    replies[n] = await forecast(n, brief)
  })
  const results = questions.map(async (question) => {
    const pins = replies.flatMap((reply) => reply?.forecasts.find(({ id }) => id === question.id)?.pins ?? [])
    if (!pins.length) return []
    const placed = pins.map(async ({ place, area, people }) => {
      const name = `${place}, ${area}`
      return { name, people, position: await geocode(name) }
    })
    return [[question.id, scorePins(await Promise.all(placed), question)] as const]
  })
  return new Map((await Promise.all(results)).flat())
}
