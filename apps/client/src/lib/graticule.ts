import { rad, type LatLon } from '@mapguessr/shared'

const LINE_EVERY = 15
const POINT_EVERY = 3

/** The meridians and parallels of a globe seen from far above `center`, as an SVG path in a circle of radius 1. */
export function graticulePath(center: LatLon): string {
  const lines: LatLon[][] = []
  for (let lon = -180; lon < 180; lon += LINE_EVERY) {
    lines.push(steps(-75, 75).map((lat) => ({ lat, lon })))
  }
  for (let lat = -75; lat <= 75; lat += LINE_EVERY) {
    lines.push(steps(-180, 180).map((lon) => ({ lat, lon })))
  }
  return lines.map((line) => visiblePath(line, center)).join('')
}

const steps = (from: number, to: number): number[] =>
  Array.from({ length: (to - from) / POINT_EVERY + 1 }, (_, i) => from + i * POINT_EVERY)

function visiblePath(line: LatLon[], center: LatLon): string {
  let path = ''
  let drawing = false
  for (const point of line) {
    const { x, y, inFront } = project(point, center)
    if (inFront) path += `${drawing ? 'L' : 'M'}${x.toFixed(3)} ${y.toFixed(3)}`
    drawing = inFront
  }
  return path
}

function project({ lat, lon }: LatLon, center: LatLon): { x: number; y: number; inFront: boolean } {
  const turn = rad(lon - center.lon)
  const [sinLat, cosLat] = [Math.sin(rad(lat)), Math.cos(rad(lat))]
  const [sinCenter, cosCenter] = [Math.sin(rad(center.lat)), Math.cos(rad(center.lat))]
  return {
    x: cosLat * Math.sin(turn),
    y: -(cosCenter * sinLat - sinCenter * cosLat * Math.cos(turn)),
    inFront: sinCenter * sinLat + cosCenter * cosLat * Math.cos(turn) >= 0,
  }
}
