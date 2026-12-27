import type { MatchingQuestions } from '@mapguessr/shared'
import { plural } from './format.ts'

/** What the lobby says when the choices leave too few questions, or null when there are enough. */
export function poolWarning({ unseen, total }: MatchingQuestions, rounds: number): string | null {
  if (total === 0) return 'No questions match these choices. Pick a wider region or another difficulty.'
  if (total < rounds) {
    return `Only ${plural(total, 'question')} match these choices, so the game will be shorter than ${rounds}.`
  }
  if (unseen < rounds) {
    const news =
      unseen === 0 ? 'Someone here has seen every matching question.' : `Only ${unseen} are new to everyone here.`
    return `${news} The rest of the game reuses old ones, least seen first.`
  }
  return null
}
