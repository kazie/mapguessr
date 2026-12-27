import type { Frame, Question } from '@mapguessr/shared'
import { judgeBlind, type Blind } from './blind.ts'
import { ENDS, type Outcome, type Session } from './run-files.ts'
import { SHARES, slotOf } from './quotas.ts'
import { SlotSchema } from './schemas.ts'
import { wordingCounts } from './variety.ts'

/** Everything here is made of counts, so it may be printed. */

type Counts = Record<string, number>

export function countBy<T>(items: readonly T[], key: (item: T) => string = String): Counts {
  const counts: Counts = {}
  for (const item of items) counts[key(item)] = (counts[key(item)] ?? 0) + 1
  return counts
}

export const byCount = (counts: Counts): string =>
  Object.entries(counts)
    .sort(([, a], [, b]) => b - a)
    .map(([name, n]) => `${name} ${n}`)
    .join(', ') || 'none'

export const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '-')

/** Questions per value next to the targets, and how they are worded. */
export function describeMix(questions: readonly Question[], frames: ReadonlyMap<string, Frame>): string[] {
  const slots = questions.map((question) => slotOf(question, frames))
  const balanced = SlotSchema.keyof().options.map((field) => {
    const counts = countBy(slots, (slot) => slot[field])
    const parts = Object.entries(SHARES[field]).map(([name, share]) => {
      const n = counts[name] ?? 0
      return `${name} ${n} (${percent(n, questions.length)}/${percent(share, 1)})`
    })
    return `${field}: ${parts.join(', ')}`
  })
  return [...balanced, `wording: ${byCount(wordingCounts(questions.map(({ question }) => question)))}`]
}

export function describeRun(outcomes: readonly Outcome[], sessions: readonly Session[]): string[] {
  const reached = (end: Outcome['end']) =>
    outcomes.filter((outcome) => ENDS.indexOf(outcome.end) >= ENDS.indexOf(end)).length
  const stages = [
    ['ideas', outcomes.length],
    ['written', reached('failed-checks')],
    ['passed the checks', reached('unjudged')],
    ['approved', reached('failed-blind')],
    ['survived the blind round', reached('failed-recheck')],
    ['added', reached('added')],
  ] as const
  const funnel = stages.map(([name, n], i) => `${name} ${n}${i ? ` (${percent(n, stages[i - 1][1])})` : ''}`)

  const reasons = ENDS.filter((end) => end !== 'added').flatMap((end) => {
    const ended = outcomes.filter((outcome) => outcome.end === end)
    if (!ended.length) return []
    const codes = countBy(ended.flatMap(({ codes }) => codes))
    return [`${end} ${ended.length}${Object.keys(codes).length ? `: ${byCount(codes)}` : ''}`]
  })

  const usd = (part: readonly Session[]) => part.reduce((sum, { costUsd }) => sum + costUsd, 0)
  const agents = Array.from(
    Map.groupBy(sessions, ({ agent }) => agent),
    ([agent, own]) => `${agent} $${usd(own).toFixed(2)} in ${own.length}`,
  )
  const added = reached('added')
  return [
    funnel.join(' → '),
    ...reasons,
    `cost: $${usd(sessions).toFixed(2)}${added ? `, $${(usd(sessions) / added).toFixed(2)} per question` : ''}` +
      (agents.length ? ` (${agents.join(', ')} sessions)` : ''),
  ]
}

/** How well players would guess, without what they would guess. */
export function describeBlind(rounds: readonly Blind[]): string {
  const verdicts = rounds.map(judgeBlind)
  const measured = countBy(verdicts, ({ difficulty }) => difficulty ?? 'not measured')
  const flaws = countBy(verdicts.flatMap(({ flaw }) => flaw ?? []))
  return `${byCount(measured)}; flaws: ${byCount(flaws)}`
}
