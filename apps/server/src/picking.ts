import {
  DIFFICULTIES,
  REGIONS,
  REGION_WEIGHTS,
  tonesUpTo,
  type MatchingQuestions,
  type Question,
  type Region,
  type Settings,
} from '@mapguessr/shared'
import { z } from 'zod'
import type { DB } from './db.ts'
import type { KeyHash } from './keys.ts'
import { getQuestion } from './questions.ts'

type Filters = Pick<Settings, 'region' | 'darkestTone' | 'difficulty'>

interface Audience {
  settings: Filters
  /** Everyone in the room who joined, a hosted game's host included: they see each question too. */
  keys: readonly KeyHash[]
  /** Questions on a frame that isn't in the catalogue can't be played. */
  frameIds: readonly string[]
}

const CandidateSchema = z.object({
  id: z.string(),
  region: z.enum(REGIONS),
  /** Showings to these players, added up. */
  seen: z.number(),
})
export type Candidate = z.infer<typeof CandidateSchema>

/** The questions in rotation that match every filter exactly. */
function candidates(db: DB, { settings, keys, frameIds }: Audience): Candidate[] {
  const weights = REGION_WEIGHTS[settings.region]
  const difficulties = settings.difficulty === 'any' ? DIFFICULTIES : [settings.difficulty]
  return db
    .prepare(
      `SELECT q.id, q.region, coalesce(sum(s.times), 0) AS seen
       FROM questions q
       LEFT JOIN seen s ON s.question_id = q.id AND s.key_hash IN (SELECT value FROM json_each(:keys))
       WHERE q.status = 'active'
         AND q.region IN (SELECT value FROM json_each(:regions))
         AND q.tone IN (SELECT value FROM json_each(:tones))
         AND q.difficulty IN (SELECT value FROM json_each(:difficulties))
         AND q.frame_id IN (SELECT value FROM json_each(:frameIds))
       GROUP BY q.id`,
    )
    .all({
      keys: JSON.stringify(keys),
      regions: JSON.stringify(REGIONS.filter((region) => weights[region])),
      tones: JSON.stringify(tonesUpTo(settings.darkestTone)),
      difficulties: JSON.stringify(difficulties),
      frameIds: JSON.stringify(frameIds),
    })
    .map((row) => CandidateSchema.parse(row))
}

export function countMatching(db: DB, audience: Audience): MatchingQuestions {
  const matching = candidates(db, audience)
  return { unseen: matching.filter(({ seen }) => seen === 0).length, total: matching.length }
}

/** Up to `count` different questions, fewer when fewer match. */
export function pickQuestions(db: DB, audience: Audience, count: number): Question[] {
  return draw(candidates(db, audience), REGION_WEIGHTS[audience.settings.region], count).flatMap(
    ({ id }) => getQuestion(db, id)?.question ?? [],
  )
}

/**
 * The least seen come first, whatever their region. Only among equally seen ones do the weights decide the region, so
 * a seen question never comes up while an unseen one is left.
 */
export function draw(
  all: readonly Candidate[],
  weights: Partial<Record<Region, number>>,
  count: number,
  random: () => number = Math.random,
): Candidate[] {
  const left = [...all]
  const drawn: Candidate[] = []
  while (drawn.length < count && left.length) {
    const fewest = Math.min(...left.map(({ seen }) => seen))
    const pool = Map.groupBy(
      left.filter(({ seen }) => seen === fewest),
      ({ region }) => region,
    )
    const inRegion = weightedChoice(
      [...pool].map(([region, items]) => ({ item: items, weight: weights[region] ?? 0 })),
      random,
    )
    const next = inRegion[Math.floor(random() * inRegion.length)]
    drawn.push(next)
    left.splice(left.indexOf(next), 1)
  }
  return drawn
}

function weightedChoice<T>(options: readonly { item: T; weight: number }[], random: () => number): T {
  let point = random() * options.reduce((sum, { weight }) => sum + weight, 0)
  const hit = options.find(({ weight }) => (point -= weight) < 0)
  return (hit ?? options[options.length - 1]).item
}
