import type { Bbox, Frame, LatLon } from '@mapguessr/shared'
import { LngLat, type Map as MapLibreMap, type PaddingOptions } from 'maplibre-gl'
import {
  boundsAround,
  controlsBox,
  flatBounds,
  globeView,
  isGlobe,
  MAX_ZOOM,
  wholeGlobe,
  type View,
  type Viewport,
} from './camera.ts'
import { capAround } from './geodesy.ts'
import type { Shot } from './mapCamera.ts'

const FRAME_PADDING_PX = 8
/** Room for pins and their names at the edges of the screen, as a share of its shorter side. */
const REVEAL_PADDING = 0.16
/** How much closer than the opening shot the reveal goes at most, so that people still see where they are. */
const REVEAL_ZOOM_IN = { flat: 1.7, globe: 1.6, placeAlone: 0.8 } as const

function fit(map: MapLibreMap, bounds: Bbox, padding: number | PaddingOptions, maxZoom: number): View {
  const [west, south, east, north] = bounds
  const camera = map.cameraForBounds([west, south, east, north], { padding, maxZoom })
  // Undefined on a screen smaller than its padding.
  const { lng, lat } = LngLat.convert(camera?.center ?? [(west + east) / 2, (south + north) / 2])
  return { center: { lat, lon: lng }, zoom: camera?.zoom ?? map.getZoom() }
}

/** Shows the whole frame. */
export const openingShot =
  (frame: Frame, globe: boolean): Shot =>
  (map, viewport) =>
    isGlobe(frame, globe) ? wholeGlobe(viewport) : fit(map, flatBounds(frame), FRAME_PADDING_PX, MAX_ZOOM[frame.level])

/** Leaves out the buttons' corner by the side that costs the least room. */
function paddingAround(viewport: Viewport, controls: boolean): PaddingOptions {
  const { width, height } = viewport
  const side = Math.min(width, height) * REVEAL_PADDING
  const padding = { top: side, right: side, bottom: side, left: side }
  if (!controls) return padding
  const buttons = controlsBox(viewport)
  return height > width
    ? { ...padding, bottom: Math.max(side, buttons.height) }
    : { ...padding, left: Math.max(side, buttons.width) }
}

interface PointsShot {
  frame: Frame
  globe: boolean
  controls: boolean
  points: readonly [LatLon, ...LatLon[]]
  /** The middle of the picture when the points don't fit on one side of the globe. */
  focus: LatLon
}

/** Shows all the points, or as many as one side of the globe has. */
export const pointsShot =
  ({ frame, globe, controls, points, focus }: PointsShot): Shot =>
  (map, viewport) => {
    const closerBy = (most: number) => (points.length > 1 ? most : REVEAL_ZOOM_IN.placeAlone)
    if (isGlobe(frame, globe)) {
      const padding = Math.min(viewport.width, viewport.height) * REVEAL_PADDING
      const cap = capAround(points)
      // Not from the opening shot: the same zoom shows a larger globe closer to the poles.
      const maxZoom = wholeGlobe(viewport, cap.center).zoom + closerBy(REVEAL_ZOOM_IN.globe)
      return globeView(cap, viewport, padding, maxZoom) ?? wholeGlobe(viewport, focus)
    }
    const opening = openingShot(frame, globe)(map, viewport)
    const maxZoom = Math.min(MAX_ZOOM[frame.level], opening.zoom + closerBy(REVEAL_ZOOM_IN.flat))
    return fit(map, boundsAround(points), paddingAround(viewport, controls), maxZoom)
  }
