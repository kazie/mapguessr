import { describe, expect, it } from 'vitest'
import { boundsAround, globeEdgePx, globeView, isBehindGlobe, keepOnFlatMap, wholeGlobe } from '@/map/camera.ts'

const DESKTOP = { width: 1920, height: 1080 }
const PHONE = { width: 390, height: 844 }

describe('boundsAround', () => {
  it('holds a single point', () => {
    expect(boundsAround([{ lat: 10, lon: 20 }])).toEqual([20, 10, 20, 10])
  })

  it('holds points the ordinary way round', () => {
    const bounds = boundsAround([
      { lat: 60, lon: 20 },
      { lat: 40, lon: -10 },
      { lat: 50, lon: 5 },
    ])
    expect(bounds).toEqual([-10, 40, 20, 60])
  })

  it('goes over the date line when that is shorter', () => {
    const bounds = boundsAround([
      { lat: -18, lon: 178 },
      { lat: -14, lon: -171 },
    ])
    expect(bounds).toEqual([178, -18, 189, -14])
  })
})

describe('keepOnFlatMap', () => {
  const keep = (viewport: typeof PHONE, lat: number, zoom: number) =>
    keepOnFlatMap({ center: { lat, lon: 200 }, zoom }, viewport, 8)

  it('leaves an ordinary view alone', () => {
    const { center, zoom } = keep(DESKTOP, 48, 5)
    expect(center.lat).toBeCloseTo(48)
    expect(center.lon).toBe(200)
    expect(zoom).toBe(5)
  })

  it('lets a phone held upright show the whole width of the world, and no more', () => {
    expect(512 * 2 ** keep(PHONE, 0, -5).zoom).toBeCloseTo(PHONE.width)
  })

  it('stops at the top of the map', () => {
    const atTop = keep(DESKTOP, 85, 3).center.lat
    expect(atTop).toBeLessThan(80)
    expect(keep(DESKTOP, 84, 3).center.lat).toBeCloseTo(atTop)
  })

  it('obeys the closest zoom', () => {
    expect(keep(DESKTOP, 0, 12).zoom).toBe(8)
  })
})

describe('the whole globe', () => {
  it.each([
    ['desktop', DESKTOP],
    ['phone', PHONE],
  ])('fits on a %s with a little room, wherever it is turned', (_, viewport) => {
    for (const lat of [0, 45, -70]) {
      const diameter = 2 * globeEdgePx(wholeGlobe(viewport, { lat, lon: 0 }), viewport)
      expect(diameter).toBeCloseTo(0.92 * Math.min(viewport.width, viewport.height), 5)
    }
  })

  it.each([89, 90, -90])('is as large at %i degrees as where MapLibre stops scaling it', (lat) => {
    const edge = { lat: 85.051129, lon: 0 }
    expect(wholeGlobe(DESKTOP, { lat, lon: 0 }).zoom).toBeCloseTo(wholeGlobe(DESKTOP, edge).zoom)
    expect(globeView({ center: { lat, lon: 0 }, radius: 0.2 }, DESKTOP, 100, 9)?.zoom).toBeCloseTo(
      globeView({ center: edge, radius: 0.2 }, DESKTOP, 100, 9)?.zoom ?? NaN,
    )
  })

  it('hides the far side', () => {
    const view = wholeGlobe(DESKTOP, { lat: 0, lon: 0 })
    expect(isBehindGlobe({ lat: 0, lon: 60 }, view, DESKTOP)).toBe(false)
    expect(isBehindGlobe({ lat: 0, lon: 90 }, view, DESKTOP)).toBe(true)
    expect(isBehindGlobe({ lat: 0, lon: 180 }, view, DESKTOP)).toBe(true)
  })
})

describe('globeView', () => {
  const center = { lat: 0, lon: 0 }

  it('comes closer for a smaller part, but not beyond the limit', () => {
    const zoom = (radius: number) => globeView({ center, radius }, DESKTOP, 100, 5)?.zoom ?? NaN
    expect(zoom(0.2)).toBeGreaterThan(zoom(0.6))
    expect(zoom(0)).toBe(5)
  })

  it('never shows less than the whole globe needs', () => {
    expect(globeView({ center, radius: 1 }, PHONE, 60, 5)?.zoom).toBeGreaterThanOrEqual(wholeGlobe(PHONE, center).zoom)
  })

  it('gives up when the part reaches around the globe', () => {
    expect(globeView({ center, radius: 1.3 }, DESKTOP, 100, 5)).toBeNull()
  })
})
