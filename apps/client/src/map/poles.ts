import { clamp, type LatLon } from '@mapguessr/shared'
import type { Position } from './geodesy.ts'

/** The flat map and the map files end here. MapLibre draws lines that go further along this edge. */
export const MAX_LATITUDE = 85.051129
/** Far enough inside a flat map that a mark isn't cut in half by its edge. */
const FLAT_MARK_LATITUDE = 84

const pullIn = (lat: number): number => clamp(lat, -FLAT_MARK_LATITUDE, FLAT_MARK_LATITUDE)

/** Where a flat map can show a place: the poles themselves are not on it. */
export const onFlatMap = <T extends LatLon>(place: T): T => ({ ...place, lat: pullIn(place.lat) })

export const lineOnFlatMap = (line: readonly Position[]): Position[] => line.map(([lon, lat]) => [lon, pullIn(lat)])

/** What of a line a globe can show: up to two parts, when it passes a pole. */
export function lineOnGlobe(line: readonly Position[]): Position[][] {
  const parts: Position[][] = [[]]
  for (const position of line) {
    if (Math.abs(position[1]) <= MAX_LATITUDE) parts.at(-1)?.push(position)
    else parts.push([])
  }
  return parts.filter((part) => part.length > 1)
}
