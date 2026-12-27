import {
  addProtocol,
  AttributionControl,
  GPUInitializationError,
  LngLat,
  Map as MapLibreMap,
  setWorkerUrl,
  type GeoJSONSource,
  type StyleSpecification,
  type TransformStyleFunction,
} from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { onBeforeUnmount, onMounted, shallowRef, watch, type Ref, type ShallowRef } from 'vue'
import { keepOnFlatMap } from './camera.ts'
import type { GeoJsonData } from './geojson.ts'
import { viewportOf } from './mapCamera.ts'
import { tileFiles } from './tileFiles.ts'
import 'maplibre-gl/dist/maplibre-gl.css'

setWorkerUrl(workerUrl)
addProtocol('pmtiles', tileFiles.tile)

type MapState =
  | { kind: 'starting' }
  | { kind: 'ready'; map: MapLibreMap }
  /** This browser has no WebGL 2. */
  | { kind: 'unsupported' }

interface MapOptions {
  style: () => StyleSpecification
  maxZoom: number
  /** Called at once, before the map loads anything. */
  onCreate: (map: MapLibreMap) => void
  /** Called once, when the style is in place and before anything is drawn. */
  onReady: (map: MapLibreMap) => void
}

/** Runs a map in `container` for as long as the component lives. North stays up. */
export function useMap(
  container: Readonly<ShallowRef<HTMLElement | null>>,
  { style, maxZoom, onCreate, onReady }: MapOptions,
): { state: ShallowRef<MapState>; reload: () => void } {
  const state = shallowRef<MapState>({ kind: 'starting' })
  let created: MapLibreMap | null = null

  onMounted(() => {
    if (!container.value) return
    created = createMap(container.value, style(), maxZoom)
    if (!created) {
      state.value = { kind: 'unsupported' }
      return
    }
    onCreate(created)
    created.on('style.load', ({ target: map }) => limitView(map))
    // Before this the map isn't a globe yet, and would hold the camera to the limits of a flat map.
    created.once('style.load', ({ target: map }) => {
      state.value = { kind: 'ready', map }
      onReady(map)
    })
  })

  const whenReady = (change: (map: MapLibreMap) => void) => () => {
    if (state.value.kind === 'ready') change(state.value.map)
  }
  watch(
    style,
    whenReady((map) => map.setStyle(style(), { transformStyle: keepDrawings })),
  )

  onBeforeUnmount(() => created?.remove())

  /** Starts the sources over. Their own `setUrl` leaves failed tiles waiting forever. */
  const reload = whenReady((map) => map.setStyle(style(), { transformStyle: keepDrawings, diff: false }))

  return { state, reload }
}

/** Null when the browser has no WebGL 2. */
function createMap(container: HTMLElement, style: StyleSpecification, maxZoom: number): MapLibreMap | null {
  try {
    const map = new MapLibreMap({
      container,
      style,
      maxZoom,
      attributionControl: false,
      dragRotate: false,
      touchPitch: false,
    })
    map.touchZoomRotate.disableRotation()
    map.keyboard.disableRotation()
    map.addControl(new AttributionControl({ compact: false }), 'bottom-right')
    return map
  } catch (error) {
    if (error instanceof GPUInitializationError) return null
    throw error
  }
}

function limitView(map: MapLibreMap): void {
  if (map.getProjection()?.type === 'globe') return
  map.setTransformConstrain(({ lat, lng: lon }, zoom) => {
    const view = keepOnFlatMap({ center: { lat, lon }, zoom }, viewportOf(map), map.getMaxZoom())
    return { center: new LngLat(view.center.lon, view.center.lat), zoom: view.zoom }
  })
}

/** What `useDrawing` drew stays when the style around it changes. */
const keepDrawings: TransformStyleFunction = (previous, next) => ({
  ...next,
  sources: Object.fromEntries(
    Object.entries(next.sources).map(([id, source]) => {
      const drawn = previous?.sources[id]
      return [id, source.type === 'geojson' && drawn?.type === 'geojson' ? drawn : source]
    }),
  ),
})

/** Keeps the style's GeoJSON `source` equal to `data`. */
export function useDrawing(
  map: Readonly<ShallowRef<MapLibreMap | null>>,
  source: string,
  data: Readonly<Ref<GeoJsonData>>,
): void {
  const draw = () => map.value?.getSource<GeoJSONSource>(source)?.setData(data.value)
  watch(map, draw)
  watch(data, draw)
}
