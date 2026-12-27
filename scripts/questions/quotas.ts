import type { Frame, Question } from '@mapguessr/shared'
import { keysOf, type Slot } from './schemas.ts'

/** The share of the pool each value should have. */
export const SHARES: { [K in keyof Slot]: Record<Slot[K], number> } = {
  region: {
    nordics: 0.21,
    europe: 0.28,
    asia: 0.12,
    'north-america': 0.1,
    africa: 0.09,
    'south-america': 0.08,
    oceania: 0.06,
    oceans: 0.06,
  },
  level: { world: 0.35, continent: 0.15, country: 0.3, city: 0.2 },
  tone: { light: 0.65, 'dark-history': 0.25, 'dark-recent': 0.1 },
  difficulty: { easy: 1 / 3, normal: 1 / 3, hard: 1 / 3 },
  category: { history: 0.35, landmarks: 0.2, 'culture-sport': 0.25, odd: 0.2 },
}

/** Balanced by themselves, and in pairs, so that the dark questions don't all end up in one region. */
const GROUPINGS: readonly (readonly (keyof Slot)[])[] = [
  ['region'],
  ['level'],
  ['tone'],
  ['difficulty'],
  ['category'],
  ['region', 'level'],
  ['region', 'tone'],
  ['region', 'difficulty'],
  ['region', 'category'],
  ['level', 'difficulty'],
  ['level', 'category'],
  ['tone', 'difficulty'],
]

/** The sea has no country and no city, so its questions use up part of the world's share. */
function levelShare(region: Slot['region'], level: Slot['level']): number {
  if (region === 'oceans') return level === 'world' ? 1 : 0
  const atSea = SHARES.region.oceans
  return (SHARES.level[level] - (level === 'world' ? atSea : 0)) / (1 - atSea)
}

const groupsOf = (slot: Slot) => GROUPINGS.map((fields) => fields.map((field) => slot[field]).join(' '))

const CELLS = keysOf(SHARES.region)
  .flatMap((region) => keysOf(SHARES.level).map((level) => ({ region, level })))
  .flatMap((slot) => keysOf(SHARES.tone).map((tone) => ({ ...slot, tone })))
  .flatMap((slot) => keysOf(SHARES.difficulty).map((difficulty) => ({ ...slot, difficulty })))
  .flatMap((slot) => keysOf(SHARES.category).map((category): Slot => ({ ...slot, category })))
  .map((slot) => ({
    slot,
    groups: groupsOf(slot),
    share:
      SHARES.region[slot.region] *
      levelShare(slot.region, slot.level) *
      SHARES.tone[slot.tone] *
      SHARES.difficulty[slot.difficulty] *
      SHARES.category[slot.category],
  }))
  .filter(({ share }) => share > 0)

const GROUP_SHARES = new Map<string, number>()
for (const { groups, share } of CELLS) {
  for (const group of groups) GROUP_SHARES.set(group, (GROUP_SHARES.get(group) ?? 0) + share)
}

/** The `count` slots that bring a pool closest to its shares, the most needed first. */
export function planSlots(pool: readonly Slot[], count: number): Slot[] {
  const size = pool.length + count
  const missing = new Map(Array.from(GROUP_SHARES, ([group, share]) => [group, share * size]))
  const take = (groups: string[]) => groups.forEach((group) => missing.set(group, (missing.get(group) ?? 0) - 1))
  const need = (groups: string[]) => groups.reduce((sum, group) => sum + (missing.get(group) ?? 0), 0)
  pool.forEach((slot) => take(groupsOf(slot)))

  return Array.from({ length: count }, () => {
    const { slot, groups } = CELLS.reduce((best, next) => (need(next.groups) > need(best.groups) ? next : best))
    take(groups)
    return slot
  })
}

/** Where a stored question sits in the balance. */
export function slotOf(question: Question, frames: ReadonlyMap<string, Frame>): Slot {
  const { region, tone, difficulty, category, frameId } = question
  return { region, tone, difficulty, category, level: frames.get(frameId)?.level ?? 'world' }
}
