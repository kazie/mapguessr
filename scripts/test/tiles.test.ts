import type { Bbox } from '@mapguessr/shared'
import { describe, expect, it } from 'vitest'
import { archiveSize, planExtracts } from '../tiles.ts'

const europe = { id: 'europe', level: 'continent', bbox: [-25, 34, 45, 71.5] } as const
const world = { id: 'world', level: 'world', bbox: [-180, -90, 180, 90] } as const
const paris = { id: 'paris', level: 'city', bbox: [2.22, 48.8, 2.48, 48.92] } as const
const newZealand = { id: 'new-zealand', level: 'country', bbox: [166.2, -47.5, 178.8, -34.2] } as const

const contains = (outer: Bbox | null | undefined, [w, s, e, n]: Bbox) =>
  !!outer && outer[0] < w && outer[1] < s && outer[2] > e && outer[3] > n

describe('planExtracts', () => {
  it('cuts one uncropped world file for the world and all continents', () => {
    const extracts = planExtracts([europe, world])
    expect(extracts.map(({ tileset, bbox }) => ({ tileset, bbox }))).toEqual([{ tileset: 'world', bbox: null }])
  })

  it('cuts one file per country and city, with room around the frame', () => {
    const extracts = planExtracts([paris, { ...paris, id: 'other' }])
    expect(extracts.map(({ tileset }) => tileset)).toEqual(['paris', 'other'])
    expect(contains(extracts[0]?.bbox, paris.bbox)).toBe(true)
  })

  it('covers what a tall phone and a wide screen show around a city', () => {
    const [west, south, east, north] = planExtracts([paris])[0]?.bbox ?? [0, 0, 0, 0]
    const parisWidth = 0.26 * Math.cos((48.86 * Math.PI) / 180)
    expect(north - south).toBeGreaterThan(1.6 * parisWidth)
    const width = (east - west) * Math.cos((48.86 * Math.PI) / 180)
    expect(width).toBeGreaterThan(1.6 * 0.12)
  })

  it('stays within the world next to the date line', () => {
    expect(planExtracts([newZealand])[0]?.bbox?.[2]).toBe(180)
  })
})

describe('archiveSize', () => {
  it('reads the size of the archive, not of the transfer', () => {
    expect(archiveSize('Extract transferred 44 MB (overfetch 0.05) for an archive size of 42 MB')).toBe(42e6)
    expect(archiveSize('Extract transferred 9 kB (overfetch 0.05) for an archive size of 1.2 GB')).toBe(1.2e9)
  })

  it('fails loudly when pmtiles changes its output', () => {
    expect(() => archiveSize('Done')).toThrow('No archive size')
  })
})
