import type { Map as MapLibreMap } from 'maplibre-gl'
import type { View, Viewport } from './camera.ts'
import { easeInOut } from './easing.ts'

/** Worked out again whenever the map changes size. */
export type Shot = (map: MapLibreMap, viewport: Viewport) => View

export interface Camera {
  /** Travels there. People who asked their system for less motion get a cut instead. */
  goTo(shot: Shot, durationMs: number): void
  /** Back to the last shot, after the user has moved the map. */
  reset(): void
}

export const viewportOf = (map: MapLibreMap): Viewport => {
  const { clientWidth: width, clientHeight: height } = map.getContainer()
  return { width, height }
}

export const viewOf = (map: MapLibreMap): View => {
  const { lat, lng: lon } = map.getCenter()
  return { center: { lat, lon }, zoom: map.getZoom() }
}

/** Holds the map on the shot it was given, also when the screen turns, until the user takes over. */
export function createCamera(map: MapLibreMap, opening: Shot): Camera {
  let shot = opening
  let isTakenOver = false

  const show = (durationMs: number) => {
    const { center, zoom } = shot(map, viewportOf(map))
    map.easeTo({ center, zoom, duration: durationMs, easing: easeInOut })
  }

  map.on('movestart', (event) => {
    if ('originalEvent' in event && event.originalEvent) isTakenOver = true
  })
  map.on('resize', () => {
    if (!isTakenOver) show(0)
  })
  show(0)

  return {
    goTo(next, durationMs) {
      shot = next
      if (!isTakenOver) show(durationMs)
    },
    reset() {
      isTakenOver = false
      show(600)
    },
  }
}
