import { NO_POINTS } from '@mapguessr/shared'
import { describe, expect, it } from 'vitest'
import { formatMiss, joinNames, ordinal, plural, pointsBreakdown } from '@/lib/format.ts'

describe('text on screen', () => {
  it.each([
    [null, 'No pin'],
    [0, 'Spot on'],
    [0.002, 'Spot on'],
    [0.34, '340 m off'],
    [3.42, '3.4 km off'],
    [1234.4, '1,234 km off'],
  ])('says how far off %s km is', (km, text) => {
    expect(formatMiss(km)).toBe(text)
  })

  it('explains points only when there is more than distance', () => {
    const base = { ...NO_POINTS, base: 4210, total: 4210 }
    expect(pointsBreakdown(base)).toBeNull()
    expect(pointsBreakdown({ ...base, speed: 120, circle: 1000 })).toBe(
      '4,210 for distance + 120 for speed + 1,000 for the circle',
    )
    expect(pointsBreakdown({ ...base, multiplier: 2 })).toBe('4,210 for distance, then doubled')
  })

  it('counts places and things', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
    ])
    expect(plural(1, 'player')).toBe('1 player')
    expect(plural(0, 'player')).toBe('0 players')
  })

  it('joins names', () => {
    expect(joinNames(['Anna'])).toBe('Anna')
    expect(joinNames(['Anna', 'Bo'])).toBe('Anna and Bo')
    expect(joinNames(['Anna', 'Bo', 'Cy'])).toBe('Anna, Bo and Cy')
  })
})
