import { greatCircleKm, type LatLon } from '@mapguessr/shared'
import { describe, expect, it } from 'vitest'
import { capAround, geodesicCircle, greatCircleArc, type Position } from '@/map/geodesy.ts'

const at = ([lon, lat]: Position): LatLon => ({ lat, lon })
const longestJump = (line: Position[]) =>
  Math.max(...line.slice(1).map(([lon], i) => Math.abs(lon - (line[i]?.[0] ?? NaN))))
const LONDON = { lat: 51.5, lon: -0.12 }
const TOKYO = { lat: 35.68, lon: 139.77 }
const SAN_FRANCISCO = { lat: 37.77, lon: -122.42 }

describe('geodesicCircle', () => {
  it.each([
    ['on the equator', { lat: 0, lon: 0 }, 500],
    ['far north', { lat: 78, lon: 15 }, 900],
    ['across the date line', { lat: -17, lon: 179 }, 800],
    ['around the pole', { lat: 85, lon: 0 }, 2000],
  ])('is equally far from its center everywhere, %s', (_, center, radiusKm) => {
    for (const point of geodesicCircle(center, radiusKm).outline) {
      expect(greatCircleKm(center, at(point))).toBeCloseTo(radiusKm, 3)
    }
  })

  it.each([90, -90, 89])('goes all the way around when its center is at %i degrees', (lat) => {
    const { outline } = geodesicCircle({ lat, lon: 0 }, 800)
    expect(Math.abs((outline.at(-1)?.[0] ?? 0) - (outline[0]?.[0] ?? 0))).toBeCloseTo(360)
    expect(longestJump(outline)).toBeLessThan(4)
  })

  it('stays in one piece across the date line', () => {
    expect(longestJump(geodesicCircle({ lat: -17, lon: 179 }, 800).outline)).toBeLessThan(2)
  })

  it('fills the closed circle itself where there is no pole inside', () => {
    const { area, outline } = geodesicCircle(LONDON, 300)
    expect(area).toEqual(outline)
    expect(area[0]?.[0]).toBeCloseTo(area.at(-1)?.[0] ?? NaN)
  })

  it.each([
    ['north', { lat: 80, lon: 20 }, 90],
    ['south', { lat: -80, lon: 20 }, -90],
  ])('fills up to the %s pole when that is inside', (_, center, pole) => {
    const { area, outline } = geodesicCircle(center, 3000)
    expect(area.filter(([, lat]) => lat === pole)).toHaveLength(2)
    expect(area[0]).toEqual(area.at(-1))
    expect(outline.some(([, lat]) => lat === pole)).toBe(false)
    const lons = area.map(([lon]) => lon)
    expect(Math.max(...lons) - Math.min(...lons)).toBeCloseTo(360)
  })
})

describe('greatCircleArc', () => {
  it('goes from end to end by the shortest way', () => {
    const arc = greatCircleArc(LONDON, TOKYO)
    const length = arc.slice(1).reduce((sum, point, i) => sum + greatCircleKm(at(arc[i] ?? point), at(point)), 0)
    expect(length).toBeCloseTo(greatCircleKm(LONDON, TOKYO), 3)
    expect(greatCircleKm(at(arc[0] ?? [0, 0]), LONDON)).toBeCloseTo(0)
    expect(greatCircleKm(at(arc.at(-1) ?? [0, 0]), TOKYO)).toBeCloseTo(0)
  })

  it('stops part of the way', () => {
    const end = greatCircleArc(LONDON, TOKYO, 0.25).at(-1) ?? [0, 0]
    expect(greatCircleKm(LONDON, at(end))).toBeCloseTo(greatCircleKm(LONDON, TOKYO) / 4, 3)
  })

  it('crosses the date line without a jump', () => {
    expect(longestJump(greatCircleArc(TOKYO, SAN_FRANCISCO))).toBeLessThan(10)
  })

  it('stays put between a place and itself', () => {
    expect(greatCircleArc(LONDON, LONDON)).toEqual([
      [LONDON.lon, LONDON.lat],
      [LONDON.lon, LONDON.lat],
    ])
  })
})

describe('capAround', () => {
  it('is a point for one place', () => {
    const { center, radius } = capAround([TOKYO])
    expect(greatCircleKm(center, TOKYO)).toBeCloseTo(0)
    expect(radius).toBeCloseTo(0)
  })

  it('centers between places on both sides of the date line', () => {
    const { center, radius } = capAround([
      { lat: 0, lon: 170 },
      { lat: 0, lon: -170 },
    ])
    expect(Math.abs(center.lon)).toBeCloseTo(180)
    expect(radius).toBeCloseTo((10 * Math.PI) / 180)
  })

  it('still answers for opposite places', () => {
    const { center, radius } = capAround([
      { lat: 0, lon: 0 },
      { lat: 0, lon: 180 },
    ])
    expect(center).toEqual({ lat: 0, lon: 0 })
    expect(radius).toBeCloseTo(Math.PI)
  })
})
