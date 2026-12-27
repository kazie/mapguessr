import { describe, expect, it } from 'vitest'
import { greatCircleArc } from '@/map/geodesy.ts'
import { lineOnFlatMap, lineOnGlobe, onFlatMap } from '@/map/poles.ts'

const SOUTH_POLE = { lat: -90, lon: 0 }
const SVALBARD = { lat: 78, lon: 16 }
const CHUKOTKA = { lat: 66, lon: -170 }

const latitudes = (lines: [number, number][][]) => lines.flat().map(([, lat]) => Math.abs(lat))

describe('a flat map', () => {
  it('shows a pole just inside its edge and leaves other places alone', () => {
    expect(onFlatMap({ ...SOUTH_POLE, name: 'South Pole' })).toEqual({ lat: -84, lon: 0, name: 'South Pole' })
    expect(onFlatMap(SVALBARD)).toEqual(SVALBARD)
  })

  it('draws a line to a pole up to the mark there', () => {
    const line = lineOnFlatMap(greatCircleArc({ lat: -70, lon: 120 }, SOUTH_POLE))
    expect(line.at(-1)?.[0]).toBeCloseTo(0)
    expect(line.at(-1)?.[1]).toBe(-84)
  })
})

describe('a globe', () => {
  it('leaves out the part of a line around the pole, which MapLibre would bend', () => {
    const parts = lineOnGlobe(greatCircleArc(SVALBARD, CHUKOTKA))
    expect(parts).toHaveLength(2)
    expect(Math.max(...latitudes(parts))).toBeLessThan(85.06)
    expect(parts[0]?.[0]?.[1]).toBeCloseTo(SVALBARD.lat)
    expect(parts[1]?.at(-1)?.[1]).toBeCloseTo(CHUKOTKA.lat)
  })

  it('keeps an ordinary line whole, and has none for a pin beside the pole', () => {
    const line = greatCircleArc(SVALBARD, { lat: 50, lon: 10 })
    expect(lineOnGlobe(line)).toEqual([line])
    expect(lineOnGlobe(greatCircleArc({ lat: -88, lon: 5 }, SOUTH_POLE))).toEqual([])
  })
})
