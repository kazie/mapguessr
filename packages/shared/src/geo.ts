export interface LatLon {
  lat: number
  lon: number
}

/** West, south, east, north in degrees. East is above 180 when the box crosses the date line. */
export type Bbox = readonly [west: number, south: number, east: number, north: number]

export const EARTH_RADIUS_KM = 6371.0088
export const rad = (deg: number) => (deg * Math.PI) / 180

export function greatCircleKm(a: LatLon, b: LatLon): number {
  const sinLat = Math.sin(rad(b.lat - a.lat) / 2)
  const sinLon = Math.sin(rad(b.lon - a.lon) / 2)
  const h = sinLat ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * sinLon ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Maps can report longitudes beyond ±180 after panning around the world. */
export const wrapLon = (lon: number): number => ((((lon + 180) % 360) + 360) % 360) - 180

export function bboxContains([west, south, east, north]: Bbox, { lat, lon }: LatLon): boolean {
  if (lat < south || lat > north) return false
  return (lon >= west && lon <= east) || (lon + 360 >= west && lon + 360 <= east)
}
