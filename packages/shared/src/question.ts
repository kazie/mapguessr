import type { Question } from './schemas.ts'

export const CATEGORIES = ['history', 'landmarks', 'culture-sport', 'odd'] as const
export type Category = (typeof CATEGORIES)[number]

/** Where the answer is. `europe` excludes the Nordics; `oceans` covers open sea and the poles. */
export const REGIONS = [
  'nordics',
  'europe',
  'africa',
  'asia',
  'north-america',
  'south-america',
  'oceania',
  'oceans',
] as const
export type Region = (typeof REGIONS)[number]

export const DIFFICULTIES = ['easy', 'normal', 'hard'] as const
export type Difficulty = (typeof DIFFICULTIES)[number]

/** From lightest to darkest: the order matters to `tonesUpTo`. */
export const TONES = ['light', 'dark-history', 'dark-recent'] as const
export type Tone = (typeof TONES)[number]
export const tonesUpTo = (darkest: Tone): Tone[] => TONES.slice(0, TONES.indexOf(darkest) + 1)

/**
 * All a client gets before the reveal. The frame follows when the map opens. The server sends a random `id` here, since
 * the real one can give the answer away; that comes with the reveal.
 */
export type PublicQuestion = Pick<Question, 'id' | 'question' | 'category'>
export const toPublic = ({ id, question, category }: PublicQuestion): PublicQuestion => ({ id, question, category })

export type RevealedQuestion = PublicQuestion & Pick<Question, 'place' | 'explanation' | 'sources'>
export const toRevealed = (q: Question): RevealedQuestion => ({
  ...toPublic(q),
  place: q.place,
  explanation: q.explanation,
  sources: q.sources,
})
