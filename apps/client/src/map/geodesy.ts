import { clamp, EARTH_RADIUS_KM, greatCircleKm, rad, wrapLon, type LatLon } from '@mapguessr/shared'

/** Longitude first, as in GeoJSON. */
export type Position = [lon: number, lat: number]

const CIRCLE_STEPS = 128
/** Long lines need more points to look round: one per this distance, within limits. */
const ARC_STEP_KM = 100
const ARC_STEPS = { min: 16, max: 160 } as const

export const deg = (radians: number) => (radians * 180) / Math.PI
/** In radians, seen from the middle of the Earth. */
export const angleBetween = (a: LatLon, b: LatLon) => greatCircleKm(a, b) / EARTH_RADIUS_KM

/** Moves each longitude next to the one before it, so that a line over the date line doesn't cross the whole map. */
function unwrap(positions: Position[]): Position[] {
  let previous = positions[0]?.[0] ?? 0
  return positions.map(([lon, lat]) => {
    previous += wrapLon(lon - previous)
    return [previous, lat]
  })
}

function destination({ lat, lon }: LatLon, bearing: number, distanceKm: number): Position {
  const angle = distanceKm / EARTH_RADIUS_KM
  const sinLat = Math.sin(rad(lat)) * Math.cos(angle) + Math.cos(rad(lat)) * Math.sin(angle) * Math.cos(bearing)
  // The usual formula multiplies both by the cosine of the latitude, which leaves nothing but rounding errors at a pole.
  const east = Math.sin(bearing) * Math.sin(angle)
  const north = Math.cos(rad(lat)) * Math.cos(angle) - Math.sin(rad(lat)) * Math.sin(angle) * Math.cos(bearing)
  return [lon + deg(Math.atan2(east, north)), deg(Math.asin(sinLat))]
}

export interface Circle {
  /** Every point is equally far from the center over the ground. */
  outline: Position[]
  /** A closed ring for a fill. Around a pole it also follows the edge of the map. */
  area: Position[]
}

export function geodesicCircle(center: LatLon, radiusKm: number): Circle {
  const outline = unwrap(
    Array.from({ length: CIRCLE_STEPS + 1 }, (_, i) => destination(center, (i / CIRCLE_STEPS) * 2 * Math.PI, radiusKm)),
  )
  const pole = [90, -90].find((lat) => greatCircleKm(center, { lat, lon: center.lon }) < radiusKm)
  const first = outline[0]
  const last = outline.at(-1)
  if (pole === undefined || !first || !last) return { outline, area: outline }
  return { outline, area: [...outline, [last[0], pole], [first[0], pole], first] }
}

type Vector = readonly [number, number, number]

const toVector = ({ lat, lon }: LatLon): Vector => [
  Math.cos(rad(lat)) * Math.cos(rad(lon)),
  Math.cos(rad(lat)) * Math.sin(rad(lon)),
  Math.sin(rad(lat)),
]
const toLatLon = ([x, y, z]: Vector): LatLon => ({
  lat: deg(Math.atan2(z, Math.hypot(x, y))),
  lon: deg(Math.atan2(y, x)),
})
const blend = (a: Vector, b: Vector, weightA: number, weightB: number): Vector => [
  a[0] * weightA + b[0] * weightB,
  a[1] * weightA + b[1] * weightB,
  a[2] * weightA + b[2] * weightB,
]

/** The shortest line over the ground. With `share` below 1 it stops that far along. */
export function greatCircleArc(from: LatLon, to: LatLon, share = 1): Position[] {
  const angle = angleBetween(from, to)
  if (angle === 0) return Array.from({ length: 2 }, (): Position => [from.lon, from.lat])
  const wanted = Math.ceil((angle * EARTH_RADIUS_KM) / ARC_STEP_KM)
  const steps = clamp(wanted, ARC_STEPS.min, ARC_STEPS.max)
  const a = toVector(from)
  const b = toVector(to)
  const at = (way: number): Position => {
    const { lon, lat } = toLatLon(blend(a, b, Math.sin((1 - way) * angle), Math.sin(way * angle)))
    return [lon, lat]
  }
  return unwrap(Array.from({ length: steps + 1 }, (_, i) => at((i / steps) * share)))
}

/** A round part of the globe. */
export interface Cap {
  center: LatLon
  /** From the center to the edge, in radians over the ground. */
  radius: number
}

/** Holds all the points, and is centered on their middle. */
export function capAround(points: readonly [LatLon, ...LatLon[]]): Cap {
  const sum = points.map(toVector).reduce((total, point) => blend(total, point, 1, 1))
  // Points on opposite sides cancel out, and then any center is as good.
  const center = Math.hypot(...sum) < 1e-9 ? points[0] : toLatLon(sum)
  return { center, radius: Math.max(...points.map((point) => angleBetween(center, point))) }
}
