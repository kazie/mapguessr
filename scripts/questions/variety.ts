import type { Category } from '@mapguessr/shared'
import type { Slot } from './schemas.ts'

/**
 * What planners and writers can't keep varied by themselves, because each sees only a few questions: they get a theme
 * and a shape for every idea.
 */

const THEMES: Record<Category, readonly string[]> = {
  history: [
    'an invention or a scientific discovery',
    'the first shop, factory or garage of a brand everybody knows',
    'a meeting, treaty or political blunder',
    'exploration and travel',
    'everyday life in another century',
    'a king, queen or dictator behaving oddly',
    'engineering that people said would never work',
    'a heist, hoax or escape',
  ],
  landmarks: [
    'a sight in a place Swedes go on holiday, but not the first one they think of',
    'a natural wonder that looks unreal',
    'a building with a ridiculous story',
    'a bridge, tunnel, dam or tower',
    'a statue or monument with a strange subject',
    'an abandoned place',
  ],
  'culture-sport': [
    'food or drink, and where it really comes from',
    'a pop or rock song, band or festival',
    'where a famous film or series was really shot',
    'football or another team sport',
    'the Olympics, winter sports or motor sport',
    'a game, toy or comic',
    'a book, painting or author',
  ],
  odd: [
    'a record nobody asked for',
    'an animal with a job, a title or a criminal record',
    'a town that did something silly on purpose',
    'a border, law or island that makes no sense',
    'a product or plan that failed splendidly',
    'an unlikely competition or tradition',
  ],
}

/** Only one is about many dead: those weigh on an evening. */
const DARK_THEMES = [
  'one public figure killed or overthrown',
  'spies, defectors or secret weapons',
  'an expedition that went wrong',
  'pirates, outlaws or a famous crime against the powerful',
  'a disaster or battle with many dead, seen through one detail',
  'a narrow escape or rescue',
  'an accident that changed the rules',
]

/** A theme for each slot. The pool decides where in the lists to go on, so that small runs don't repeat the start. */
export function planThemes(pool: readonly Slot[], slots: readonly Slot[]): string[] {
  const used = new Map<readonly string[], number>()
  const next = ({ tone, category }: Slot): string => {
    const themes = tone === 'light' ? THEMES[category] : DARK_THEMES
    const n = used.get(themes) ?? 0
    used.set(themes, n + 1)
    return themes[n % themes.length]
  }
  pool.forEach(next)
  return slots.map(next)
}

const SHORT = 100
export const LONGEST_QUESTION = 130

const endsBare = (question: string) => /[^\w\s-]\s+where\?$/i.test(question.trim())
const asksFirst = (question: string) => /^(?:(?:at|from|in|near|on|to) )?(?:what|where|which)\b/i.test(question.trim())

export interface Shape {
  brief: string
  fits: (question: string) => boolean
}

const FORMS: readonly Shape[] = [
  { brief: 'start with the ask ("Where in Norway can you…", "Which island…")', fits: asksFirst },
  {
    brief: 'start with the thing or the place, end with an ask that says what to find ("Where is that house?")',
    fits: (question) => !endsBare(question) && !asksFirst(question),
  },
  { brief: 'tell the story and end with a bare "Where?"', fits: endsBare },
  {
    brief: 'start with a person, an animal or a number, end with an ask that is part of the story',
    fits: (question) => !endsBare(question) && !asksFirst(question),
  },
]

/** The form and length for the nth idea. Every combination comes round in twelve. */
export function shapeOf(n: number): Shape {
  const form = FORMS[n % FORMS.length]
  const short = n % 3 === 0
  return {
    brief: `${form.brief}; ${short ? `under ${SHORT}` : `${SHORT} to ${LONGEST_QUESTION}`} characters`,
    fits: (question) => form.fits(question) && (!short || question.length < SHORT),
  }
}

/** How the questions read as a set. */
export function wordingCounts(questions: readonly string[]): Record<string, number> {
  const count = (test: (question: string) => boolean) => questions.filter(test).length
  return {
    [`under ${SHORT} characters`]: count((question) => question.length < SHORT),
    [`over ${LONGEST_QUESTION}`]: count((question) => question.length > LONGEST_QUESTION),
    'bare "Where?"': count(endsBare),
    'ask first': count(asksFirst),
  }
}
