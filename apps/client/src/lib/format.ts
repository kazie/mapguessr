import type { Points } from '@mapguessr/shared'
import { formatDistance } from '@/map/formatDistance.ts'

const LOCALE = 'en'

export const formatNumber = (value: number): string => value.toLocaleString(LOCALE)

export const plural = (count: number, one: string, many = `${one}s`): string =>
  `${formatNumber(count)} ${count === 1 ? one : many}`

const SPOT_ON_KM = 0.005

/** How far off a guess was. Null is a player who never placed a pin. */
export function formatMiss(km: number | null): string {
  if (km === null) return 'No pin'
  return km < SPOT_ON_KM ? 'Spot on' : `${formatDistance(km)} off`
}

/** How a total came about, or null when it is the distance points alone. */
export function pointsBreakdown({ base, speed, circle, multiplier }: Points): string | null {
  if (!speed && !circle && multiplier === 1) return null
  const parts = [`${formatNumber(base)} for distance`]
  if (speed) parts.push(`${formatNumber(speed)} for speed`)
  if (circle) parts.push(`${formatNumber(circle)} for the circle`)
  return multiplier === 2 ? `${parts.join(' + ')}, then doubled` : parts.join(' + ')
}

const ordinals = new Intl.PluralRules(LOCALE, { type: 'ordinal' })
const SUFFIX: Record<Intl.LDMLPluralRule, string> = {
  zero: 'th',
  one: 'st',
  two: 'nd',
  few: 'rd',
  many: 'th',
  other: 'th',
}
export const ordinal = (place: number): string => `${place}${SUFFIX[ordinals.select(place)]}`

export function joinNames(names: readonly string[]): string {
  if (names.length < 2) return names.join('')
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}
