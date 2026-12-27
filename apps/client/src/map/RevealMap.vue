<script setup lang="ts">
import { revealTimeline, tilesetOf, type Frame, type LatLon, type Place } from '@mapguessr/shared'
import type { LineLayerSpecification, Map as MapLibreMap } from 'maplibre-gl'
import { computed, ref, shallowRef, useTemplateRef, watch } from 'vue'
import type { RevealPin } from '@/lib/revealPins.ts'
import { pinColor, useTheme } from '@/themes/index.ts'
import { PALETTES } from '@/themes/palettes.ts'
import { controlsBox, isGlobe, MAX_ZOOM } from './camera.ts'
import { isLine, isPolygon } from './filters.ts'
import { formatDistance } from './formatDistance.ts'
import { greatCircleArc } from './geodesy.ts'
import { circleData, linesData, NOTHING } from './geojson.ts'
import type { Box } from './labelLayout.ts'
import { createCamera, type Camera } from './mapCamera.ts'
import MapFrame from './MapFrame.vue'
import MapMarker from './MapMarker.vue'
import PlayerPin from './PlayerPin.vue'
import { lineOnFlatMap, lineOnGlobe, onFlatMap } from './poles.ts'
import { hasReached, PIN_FALL_MS, revealProgress } from './revealProgress.ts'
import { openingShot, pointsShot } from './shots.ts'
import { mapStyle, type Overlay } from './style.ts'
import TruthMark from './TruthMark.vue'
import { useLabelLayout, type MapLabel } from './useLabelLayout.ts'
import { useDrawing } from './useMap.ts'
import { useMarkScale } from './useMarkScale.ts'

/** Shows one reveal. Give it a `key`, so that the next one starts afresh. */
const props = withDefaults(
  defineProps<{
    frame: Frame
    globe: boolean
    place: Place
    /** Furthest first. */
    pins: RevealPin[]
    /** Both on the server's clock, in ms. */
    startedAt: number
    now: number
    /** Buttons to zoom and to show the whole area again. */
    controls?: boolean
  }>(),
  { controls: true },
)

// Read once: every message from the server brings an equal copy, which would draw the whole map again.
const { frame, globe, place } = props

const FINALE_MS = 1800
/** Where the marks are, from the place they stand on, at scale 1. */
const PIN_MARK = { x: -15, y: -40, width: 30, height: 40 }
const TRUTH_MARK = { x: -22, y: -22, width: 44, height: 44 }
const TRUTH_ID = 'truth'

const timeline = computed(() => revealTimeline(props.pins.length))
const elapsed = computed(() => Math.min(props.now - props.startedAt, timeline.value.end))
const progress = computed(() => revealProgress(elapsed.value, props.pins.length))
// The progress is new on every frame. These only change when there is something else to draw.
const dropped = computed(() => progress.value.dropped)
const landed = computed(() => progress.value.landed)
const isTruthShown = computed(() => hasReached(progress.value.stage, 'truth'))
/** How far the lines have grown, 0 to 1. */
const lines = computed(() => progress.value.lines)

const onGlobe = isGlobe(frame, globe)
const shownPlace = onGlobe ? place : onFlatMap(place)
const shownPins = computed(() => (onGlobe ? props.pins : props.pins.map(onFlatMap)))
const droppedPins = computed(() => shownPins.value.slice(0, dropped.value))
const landedPins = computed(() => shownPins.value.slice(0, landed.value))

/** When the map was ready for pins. */
let readyAt = 0
/**
 * A pin comes on the page when its fall begins. For one that began before the map was ready this is negative: the
 * browser then joins the animation where it should be.
 */
const pinDelay = (index: number) => `${Math.min(0, timeline.value.pinsAt + index * timeline.value.pinEach - readyAt)}ms`

const { theme } = useTheme()
const map = shallowRef<MapLibreMap | null>(null)
const scale = useMarkScale(map)
const LINES = 'lines'
const AREA = 'area'
const overlay = computed((): Overlay => {
  const { accent } = PALETTES[theme.value].page
  const lineLayout: LineLayerSpecification['layout'] = { 'line-cap': 'round', 'line-join': 'round' }
  return {
    sources: { [AREA]: { type: 'geojson', data: NOTHING }, [LINES]: { type: 'geojson', data: NOTHING } },
    layers: [
      {
        id: 'area-fill',
        type: 'fill',
        source: AREA,
        filter: isPolygon,
        paint: { 'fill-color': accent, 'fill-opacity': 0.22 },
      },
      {
        id: 'area-edge',
        type: 'line',
        source: AREA,
        filter: isLine,
        paint: { 'line-color': accent, 'line-width': 2, 'line-dasharray': [2, 1.5] },
      },
      {
        id: 'lines-casing',
        type: 'line',
        source: LINES,
        layout: lineLayout,
        paint: { 'line-color': '#fff', 'line-width': 5 * scale.value, 'line-opacity': 0.85 },
      },
      {
        id: 'lines',
        type: 'line',
        source: LINES,
        layout: lineLayout,
        paint: { 'line-color': ['get', 'color'], 'line-width': 3 * scale.value },
      },
    ],
  }
})

const areNamesShown = ref(false)
const style = computed(() =>
  mapStyle({
    frame,
    globe,
    palette: PALETTES[theme.value].map,
    names: areNamesShown.value ? 'shown' : 'hidden',
    nameScale: scale.value,
    overlay: overlay.value,
  }),
)

let camera: Camera | undefined

const shotTowards = (focus: LatLon) =>
  pointsShot({
    frame,
    globe,
    controls: props.controls,
    points: [shownPlace, ...shownPins.value],
    focus,
  })
const timeUntil = (moment: number) => Math.max(0, moment - elapsed.value)

function start(created: MapLibreMap): void {
  readyAt = elapsed.value
  map.value = created
  camera = createCamera(created, openingShot(frame, globe))
  camera.goTo(shotTowards(shownPins.value[0] ?? shownPlace), timeUntil(timeline.value.pinsAt))
  if (isTruthShown.value) showTruth()
  created.once('load', () => (areNamesShown.value = true))
}

function showTruth(): void {
  camera?.goTo(shotTowards(shownPlace), Math.min(FINALE_MS, timeUntil(timeline.value.pointsAt)))
}
watch(isTruthShown, showTruth)

useDrawing(
  map,
  LINES,
  computed(() => {
    if (!lines.value) return NOTHING
    return linesData(
      props.pins.map((pin) => {
        const line = greatCircleArc(pin, place, lines.value)
        return { color: pinColor(pin.color), parts: onGlobe ? lineOnGlobe(line) : [lineOnFlatMap(line)] }
      }),
    )
  }),
)
useDrawing(
  map,
  AREA,
  computed(() => (isTruthShown.value && place.radiusKm ? circleData(place, place.radiusKm) : NOTHING)),
)

const scaled = ({ x, y, width, height }: Box): Box => ({
  x: x * scale.value,
  y: y * scale.value,
  width: width * scale.value,
  height: height * scale.value,
})
const truthLabel = useTemplateRef('truthLabel')
const pinLabels = useTemplateRef('pinLabels')
const placements = useLabelLayout(map, {
  onGlobe,
  reserved: (viewport) => (props.controls ? [controlsBox(viewport)] : []),
  labels: () => {
    // Distances make the labels wider as they count up.
    void lines.value
    const closestFirst = landedPins.value
      .flatMap((pin, i): MapLabel[] => {
        const element = pinLabels.value?.[i]
        return element ? [{ id: pin.id, at: pin, mark: scaled(PIN_MARK), element }] : []
      })
      .reverse()
    if (!isTruthShown.value || !truthLabel.value) return closestFirst
    return [{ id: TRUTH_ID, at: shownPlace, mark: scaled(TRUTH_MARK), element: truthLabel.value }, ...closestFirst]
  },
})
function labelStyle(id: string) {
  const placement = placements.value.get(id)
  return placement ? { transform: `translate(${placement.x}px, ${placement.y}px)` } : { visibility: 'hidden' as const }
}
</script>

<template>
  <MapFrame
    v-slot="{ map: created }"
    :style="{ '--mark-scale': scale }"
    :map-style="style"
    :tileset="tilesetOf(frame)"
    :controls
    :max-zoom="MAX_ZOOM[frame.level]"
    @ready="start"
    @reset="camera?.reset()"
  >
    <MapMarker v-for="(pin, index) in droppedPins" :key="pin.id" :map="created" :at="pin" anchor="bottom">
      <div class="landing" :style="{ '--delay': pinDelay(index), '--fall': `${PIN_FALL_MS}ms` }">
        <i class="dust" :style="{ borderColor: pinColor(pin.color) }"></i>
        <PlayerPin class="falling" :color="pin.color" />
        <div class="tip">
          <div ref="pinLabels" class="label" :style="labelStyle(pin.id)">
            <span class="name">{{ pin.name }}</span>
            <span v-if="lines" class="distance">{{ formatDistance(pin.distanceKm * lines) }}</span>
          </div>
        </div>
      </div>
    </MapMarker>
    <MapMarker v-if="isTruthShown" :map="created" :at="shownPlace" anchor="center">
      <TruthMark :theme />
      <div class="tip middle">
        <div ref="truthLabel" class="label truth-label" :style="labelStyle(TRUTH_ID)">{{ place.label }}</div>
      </div>
    </MapMarker>
  </MapFrame>
</template>

<style scoped>
.landing {
  position: relative;
}
.falling {
  transform-origin: 50% 100%;
  animation: fall var(--fall) var(--delay) backwards;
}
@keyframes fall {
  from {
    transform: translateY(-45vh);
    opacity: 0;
    animation-timing-function: cubic-bezier(0.5, 0, 0.9, 0.6);
  }
  30% {
    opacity: 1;
  }
  72% {
    transform: translateY(0) scale(1);
    animation-timing-function: ease-out;
  }
  84% {
    transform: scale(1.18, 0.78);
    animation-timing-function: ease-in-out;
  }
}
.dust {
  position: absolute;
  left: 50%;
  bottom: calc(-7px * var(--mark-scale));
  width: calc(44px * var(--mark-scale));
  height: calc(18px * var(--mark-scale));
  margin-left: calc(-22px * var(--mark-scale));
  border: 2px solid;
  border-radius: 50%;
  opacity: 0;
  animation: dust 0.6s calc(var(--delay) + var(--fall) * 0.72) ease-out;
}
@keyframes dust {
  from {
    transform: scale(0.2);
    opacity: 1;
  }
  to {
    transform: scale(1.6);
    opacity: 0;
  }
}
/* Labels are placed from the point on the map that the pin stands on. */
.tip {
  position: absolute;
  left: 50%;
  top: 100%;
  width: 0;
  height: 0;
}
.tip.middle {
  top: 50%;
}
.label {
  position: absolute;
  display: flex;
  gap: 0.45em;
  align-items: baseline;
  width: max-content;
  padding: 0.12em 0.55em;
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
  color: var(--ink);
  font: 600 calc(13.5px * var(--mark-scale)) / 1.4 var(--font-body);
  white-space: nowrap;
}
.name {
  max-width: 9em;
  overflow: hidden;
  text-overflow: ellipsis;
}
.distance {
  color: var(--ink-soft);
  font-variant-numeric: tabular-nums;
}
.truth-label {
  max-width: 15em;
  padding: 0.2em 0.7em;
  background: var(--accent);
  color: var(--accent-ink);
  font: 400 calc(18px * var(--mark-scale)) / 1.2 var(--font-display);
  white-space: normal;
  text-wrap: balance;
}
</style>
