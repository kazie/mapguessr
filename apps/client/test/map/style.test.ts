import type { Frame } from '@mapguessr/shared'
import { describe, expect, it } from 'vitest'
import { PARIS, WORLD } from '@/dev/fakes.ts'
import { mapStyle } from '@/map/style.ts'
import { PALETTES } from '@/themes/palettes.ts'

const europe: Frame = { id: 'europe', name: 'Europe', level: 'continent', bbox: [-25, 34, 45, 71.5] }

const style = (frame: Frame, options: { globe?: boolean; names?: 'none' | 'hidden' | 'shown' } = {}) =>
  mapStyle({
    frame,
    globe: options.globe ?? true,
    names: options.names ?? 'none',
    palette: PALETTES.atlas.map,
    overlay: { sources: {}, layers: [] },
  })

describe('mapStyle', () => {
  it.each([WORLD, europe, PARIS])('has no text at all while people guess: $id', (frame) => {
    expect(style(frame).layers.filter(({ type }) => type === 'symbol')).toEqual([])
    expect(style(frame, { names: 'shown' }).layers.some(({ type }) => type === 'symbol')).toBe(true)
  })

  it('is a globe only for the world, and by a plain value', () => {
    expect(style(WORLD).projection).toEqual({ type: 'globe' })
    expect(style(WORLD, { globe: false }).projection).toEqual({ type: 'mercator' })
    expect(style(europe).projection).toEqual({ type: 'mercator' })
  })

  it("draws a city from its own file, over the world's", () => {
    const { sources, layers } = style(PARIS)
    expect(Object.keys(sources)).toEqual(['world', 'paris'])
    const drawn = layers.flatMap((layer) => ('source' in layer ? [layer.source] : []))
    expect(drawn.lastIndexOf('world')).toBeLessThan(drawn.indexOf('paris'))
  })

  it('asks no other host for anything', () => {
    const { sources, 'font-faces': fonts } = style(PARIS, { names: 'shown' })
    const urls = JSON.stringify([Object.values(sources).map((source) => 'url' in source && source.url), fonts]).match(
      /https?:\/\/[^/"]+/g,
    )
    expect(new Set(urls)).toEqual(new Set([location.origin]))
  })

  it('gives every layer its own id', () => {
    const ids = style(PARIS, { names: 'shown' }).layers.map(({ id }) => id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
