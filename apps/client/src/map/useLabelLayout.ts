import { wrapLon, type LatLon } from '@mapguessr/shared'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { nextTick, onBeforeUnmount, shallowRef, watch, type ShallowRef } from 'vue'
import { isBehindGlobe, type Viewport } from './camera.ts'
import { layOutLabels, type Box, type Label, type Placement } from './labelLayout.ts'
import { viewOf, viewportOf } from './mapCamera.ts'

export interface MapLabel extends Pick<Label, 'id' | 'mark'> {
  at: LatLon
  /** What is drawn. Its size decides where it fits. */
  element: HTMLElement
}

interface LabelLayoutOptions {
  /** The most important first. */
  labels: () => MapLabel[]
  onGlobe: boolean
  /** Where labels may not go. */
  reserved: (viewport: Viewport) => Box[]
}

/** Places labels next to their pins as the map moves. Those without room, or behind the globe, are left out. */
export function useLabelLayout(
  map: Readonly<ShallowRef<MapLibreMap | null>>,
  { labels, onGlobe, reserved }: LabelLayoutOptions,
): Readonly<ShallowRef<ReadonlyMap<string, Placement>>> {
  const placements = shallowRef<ReadonlyMap<string, Placement>>(new Map())

  const layOut = () => {
    if (!map.value) return
    const viewport = viewportOf(map.value)
    const view = viewOf(map.value)
    const { lon } = view.center
    const visible: Label[] = []
    for (const { id, mark, at, element } of labels()) {
      if (onGlobe && isBehindGlobe(at, view, viewport)) continue
      // The same copy of the world that MapLibre puts the pin on.
      const tip = map.value.project([lon + wrapLon(at.lon - lon), at.lat])
      visible.push({ id, mark, tip, size: { width: element.offsetWidth, height: element.offsetHeight } })
    }
    placements.value = layOutLabels(visible, viewport, placements.value, reserved(viewport))
  }

  watch(map, (now, before) => {
    before?.off('move', layOut)
    now?.on('move', layOut)
  })
  // A new marker first has to move into the map: until then its label has no size.
  watch(labels, () => nextTick(layOut))
  onBeforeUnmount(() => map.value?.off('move', layOut))

  return placements
}
