import { clamp, rad, wrapLon, type Bbox, type Frame, type LatLon } from '@mapguessr/shared'
import { angleBetween, deg, type Cap } from './geodesy.ts'
import { MAX_LATITUDE } from './poles.ts'

export interface Viewport {
  width: number
  height: number
}
/** The corner that the map's buttons take, with a little room around them. */
export const controlsBox = ({ height }: Viewport) => ({ x: 0, y: height - 154, width: 64, height: 154 })

export interface View {
  center: LatLon
  zoom: number
}

/** MapLibre draws the whole world this many pixels wide at zoom 0. */
const WORLD_PX = 512
/** MapLibre's camera stays this many screen heights from the point it looks at: half a screen over tan(fov / 2). */
const CAMERA_HEIGHTS = 0.5 / Math.tan(rad(36.87) / 2)
/** The flat world without the empty polar seas and Antarctica, which would shrink the rest. */
const FLAT_WORLD: Bbox = [-170, -56, 190, 76]
/** The start of a world question gives away nothing about the answer: always the same side of the globe. */
const GLOBE_START: LatLon = { lat: 25, lon: 15 }
/** Share of the shorter side of the screen that the globe takes. */
const GLOBE_FILL = 0.92
/** Beyond this the pins at the edge would be seen from the side, so the camera shows the whole globe instead. */
const MAX_CAP = rad(62)

/**
 * A zoom means the same as on a flat map, which is drawn larger towards the poles. The globe shrinks to match, but only
 * as far as flat maps go.
 */
const globeShrink = (lat: number): number => Math.cos(rad(Math.min(Math.abs(lat), MAX_LATITUDE)))

/** How far players may zoom in. Beyond it the map files have nothing to add. */
export const MAX_ZOOM: Record<Frame['level'], number> = { world: 8, continent: 9, country: 12, city: 17 }

/** Pins and names grow with the map, so that people can read them on a TV across the room. */
export const markScale = ({ width, height }: Viewport): number => clamp(Math.min(width, height) / 620, 1, 1.9)

/** Only the world is shown as a globe: everything smaller looks the same flat. */
export const isGlobe = ({ level }: Pick<Frame, 'level'>, globe: boolean): boolean => globe && level === 'world'

/** What a flat map opens on. */
export const flatBounds = ({ level, bbox }: Frame): Bbox => (level === 'world' ? FLAT_WORLD : bbox)

/** Height on a flat map, from 0 at the top to 1 at the bottom. */
const flatY = (lat: number): number => (1 - Math.asinh(Math.tan(rad(lat))) / Math.PI) / 2
const latAt = (y: number): number => deg(Math.atan(Math.sinh(Math.PI * (1 - 2 * y))))

/**
 * Keeps a flat map on the screen. MapLibre's own rule is that the map must fill it, and then a phone held upright can't
 * show the world's full width.
 */
export function keepOnFlatMap({ center, zoom }: View, { width, height }: Viewport, maxZoom: number): View {
  const allowed = clamp(zoom, Math.log2(width / WORLD_PX), maxZoom)
  const halfScreen = height / 2 / (WORLD_PX * 2 ** allowed)
  const highest = Math.min(halfScreen, 1 - halfScreen)
  const y = clamp(flatY(center.lat), highest, 1 - highest)
  return { center: { lat: latAt(y), lon: center.lon }, zoom: allowed }
}

/** The smallest box around the points, over the date line where that is shorter. */
export function boundsAround(points: readonly [LatLon, ...LatLon[]]): Bbox {
  const lats = points.map(({ lat }) => lat)
  const lons = points.map(({ lon }) => wrapLon(lon)).sort((a, b) => a - b)
  // The box leaves out the widest gap between neighbours.
  const gaps = lons.map((lon, i) => ({
    after: (lons[i + 1] ?? (lons[0] ?? 0) + 360) - lon,
    west: lons[i + 1] ?? lons[0] ?? 0,
    east: lon,
  }))
  const { west, east } = gaps.reduce((widest, gap) => (gap.after > widest.after ? gap : widest))
  return [west, Math.min(...lats), east < west ? east + 360 : east, Math.max(...lats)]
}

const zoomForRadius = (radiusPx: number, lat: number): number =>
  Math.log2((radiusPx * 2 * Math.PI * globeShrink(lat)) / WORLD_PX)

/** The globe as it opens, whole. */
export function wholeGlobe({ width, height }: Viewport, center: LatLon = GLOBE_START): View {
  const camera = height * CAMERA_HEIGHTS
  const visible = (Math.min(width, height) * GLOBE_FILL) / 2
  // The visible edge is where the line of sight touches the globe, nearer than its full radius.
  const radius = visible ** 2 / camera + Math.hypot(visible ** 2 / camera, visible)
  return { center, zoom: zoomForRadius(radius, center.lat) }
}

/** Looks straight at the cap, as close as the screen allows. Null when the cap doesn't fit on one side of the globe. */
export function globeView(
  { center, radius }: Cap,
  viewport: Viewport,
  paddingPx: number,
  maxZoom: number,
): View | null {
  if (radius > MAX_CAP) return null
  const camera = viewport.height * CAMERA_HEIGHTS
  const visible = Math.max(1, Math.min(viewport.width, viewport.height) / 2 - paddingPx)
  const away = camera * Math.sin(radius) - visible * (1 - Math.cos(radius))
  const zoom = away > 0 ? zoomForRadius((visible * camera) / away, center.lat) : maxZoom
  return { center, zoom: clamp(zoom, wholeGlobe(viewport, center).zoom, maxZoom) }
}

const globeRadius = ({ center, zoom }: View): number => (WORLD_PX * 2 ** zoom) / (2 * Math.PI * globeShrink(center.lat))

/** How large the globe appears, from its middle to its edge. */
export function globeEdgePx(view: View, viewport: Viewport): number {
  const camera = viewport.height * CAMERA_HEIGHTS
  const radius = globeRadius(view)
  return (camera * radius) / Math.sqrt(camera ** 2 + 2 * camera * radius)
}

/** Whether the globe itself hides a place from the camera. */
export function isBehindGlobe(place: LatLon, view: View, viewport: Viewport): boolean {
  const radius = globeRadius(view)
  return angleBetween(view.center, place) > Math.acos(radius / (radius + viewport.height * CAMERA_HEIGHTS))
}
