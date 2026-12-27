<script setup lang="ts">
import { tilesetOf, wrapLon, type Frame, type LatLon } from '@mapguessr/shared'
import type { Map as MapLibreMap, MapMouseEvent } from 'maplibre-gl'
import { computed, shallowRef } from 'vue'
import { pinColor, useTheme } from '@/themes/index.ts'
import { PALETTES } from '@/themes/palettes.ts'
import { aimCursor } from './aimCursor.ts'
import { MAX_ZOOM } from './camera.ts'
import { isLine, isPolygon } from './filters.ts'
import { circleData, NOTHING } from './geojson.ts'
import { createCamera, type Camera } from './mapCamera.ts'
import MapFrame from './MapFrame.vue'
import MapMarker from './MapMarker.vue'
import PlayerPin from './PlayerPin.vue'
import { openingShot } from './shots.ts'
import { mapStyle, type Overlay } from './style.ts'
import { useDrawing } from './useMap.ts'
import { useMarkScale } from './useMarkScale.ts'

/** Give it a new `key` for each question: the frame stays the same for as long as the map lives. */
const props = withDefaults(
  defineProps<{
    frame: Frame
    globe: boolean
    pin: LatLon | null
    /** Radius of the confidence circle around the pin. */
    circleKm: number | null
    color: number
    disabled: boolean
    /** Buttons to zoom and to show the whole area again. */
    controls?: boolean
  }>(),
  { controls: true },
)
const emit = defineEmits<{ pin: [LatLon] }>()

// Read once: every message from the server brings an equal copy, which would draw the whole map again.
const { frame, globe } = props

const { theme } = useTheme()
const cssColor = computed(() => pinColor(props.color))
const CIRCLE = 'circle'
const overlay = computed((): Overlay => ({
  sources: { [CIRCLE]: { type: 'geojson', data: NOTHING } },
  layers: [
    {
      id: 'circle-area',
      type: 'fill',
      source: CIRCLE,
      filter: isPolygon,
      paint: { 'fill-color': cssColor.value, 'fill-opacity': 0.2 },
    },
    {
      id: 'circle-edge',
      type: 'line',
      source: CIRCLE,
      filter: isLine,
      paint: { 'line-color': '#fff', 'line-width': 5, 'line-opacity': 0.75 },
    },
    {
      id: 'circle-outline',
      type: 'line',
      source: CIRCLE,
      filter: isLine,
      paint: { 'line-color': cssColor.value, 'line-width': 2.5 },
    },
  ],
}))
const style = computed(() =>
  mapStyle({
    frame,
    globe,
    palette: PALETTES[theme.value].map,
    names: 'none',
    overlay: overlay.value,
  }),
)

const map = shallowRef<MapLibreMap | null>(null)
const scale = useMarkScale(map)
let camera: Camera | undefined

useDrawing(
  map,
  CIRCLE,
  computed(() => (props.pin && props.circleKm !== null ? circleData(props.pin, props.circleKm) : NOTHING)),
)

function start(created: MapLibreMap): void {
  map.value = created
  camera = createCamera(created, openingShot(frame, globe))
  created.on('click', dropAtClick)
}

function drop({ lat, lon }: LatLon): void {
  if (!props.disabled) emit('pin', { lat, lon: wrapLon(lon) })
}

function dropAtClick({ target, originalEvent, point, lngLat: { lat, lng: lon } }: MapMouseEvent): void {
  // MapLibre also reports clicks on the pin itself, and the end of a drag that came back to where it began.
  if (originalEvent.target !== target.getCanvas()) return
  // Beside the globe, MapLibre answers with the nearest place on its edge.
  const { x, y } = target.project([lon, lat])
  if (Math.hypot(x - point.x, y - point.y) < 2) drop({ lat, lon })
}

function dropAtCenter(event: KeyboardEvent): void {
  if (!map.value || event.target !== map.value.getCanvas()) return
  event.preventDefault()
  const { lat, lng: lon } = map.value.getCenter()
  drop({ lat, lon })
}
</script>

<template>
  <MapFrame
    v-slot="{ map: created }"
    class="guess-map"
    :class="{ disabled }"
    :style="{ '--mark-scale': scale, '--aim': aimCursor(cssColor) }"
    :map-style="style"
    :tileset="tilesetOf(frame)"
    :controls
    :max-zoom="MAX_ZOOM[frame.level]"
    @ready="start"
    @reset="camera?.reset()"
    @keydown.enter="dropAtCenter"
    @keydown.space="dropAtCenter"
  >
    <MapMarker v-if="pin" :map="created" :at="pin" anchor="bottom" :draggable="!disabled" @drag="drop">
      <PlayerPin class="own-pin" :color />
    </MapMarker>
    <div v-if="!disabled" class="keyboard-aim" aria-hidden="true">
      <svg viewBox="0 0 48 48"><path d="M24 4v14M24 30v14M4 24h14M30 24h14" /></svg>
      <span>Arrow keys move the map. Enter drops your pin.</span>
    </div>
  </MapFrame>
</template>

<style scoped>
.guess-map:not(.disabled) :deep(.maplibregl-canvas) {
  cursor: var(--aim);
}
.own-pin {
  animation: drop 0.28s cubic-bezier(0.3, 1.5, 0.5, 1);
}
@keyframes drop {
  from {
    transform: translateY(-26px);
    opacity: 0;
  }
}
.keyboard-aim {
  position: absolute;
  inset: 0;
  display: none;
  pointer-events: none;
  color: var(--ink);
}
.guess-map:has(:deep(.maplibregl-canvas:focus-visible)) .keyboard-aim {
  display: block;
}
.keyboard-aim svg {
  position: absolute;
  left: calc(50% - 24px);
  top: calc(50% - 24px);
  width: 48px;
  fill: none;
  stroke: currentColor;
  stroke-width: 3;
}
.keyboard-aim span {
  position: absolute;
  left: 50%;
  top: calc(50% + 34px);
  transform: translateX(-50%);
  width: max-content;
  max-width: 90%;
  padding: 0.3em 0.8em;
  border-radius: var(--radius);
  background: var(--surface);
  font: 0.9rem/1.4 var(--font-body);
}
</style>
