<script setup lang="ts">
import type { Map as MapLibreMap, StyleSpecification } from 'maplibre-gl'
import { computed, useTemplateRef } from 'vue'
import { useTheme } from '@/themes/index.ts'
import { PALETTES } from '@/themes/palettes.ts'
import GlobeShade from './GlobeShade.vue'
import MapFailed from './MapFailed.vue'
import { useMap } from './useMap.ts'
import { useTilesProgress } from './useTilesProgress.ts'

/** A map that fills its parent, with its backdrop and buttons, and a message where there can be no map. */
const { mapStyle, tileset, maxZoom } = defineProps<{
  mapStyle: StyleSpecification
  /** These two stay the same for as long as the map lives. */
  tileset: string
  maxZoom: number
  controls: boolean
}>()
const emit = defineEmits<{ ready: [MapLibreMap]; reset: [] }>()
defineSlots<{ default(props: { map: MapLibreMap }): unknown }>()

const tiles = useTilesProgress(tileset)
const { hasFailed } = tiles
const { state, reload } = useMap(useTemplateRef<HTMLElement>('container'), {
  style: () => mapStyle,
  maxZoom,
  onCreate: tiles.follow,
  onReady: (map) => emit('ready', map),
})

function tryAgain(): void {
  tiles.restart()
  reload()
}

const isGlobe = computed(() => mapStyle.projection?.type === 'globe')
const { theme } = useTheme()
const backdrop = computed(() => PALETTES[theme.value].map.space)
</script>

<template>
  <div class="map-frame" :style="{ background: backdrop }">
    <div ref="container" class="map"></div>
    <template v-if="state.kind === 'ready'">
      <GlobeShade v-if="isGlobe" :map="state.map" />
      <slot :map="state.map" />
      <div v-if="controls" class="buttons">
        <button type="button" aria-label="Zoom in" @click="state.map.zoomIn({}, { originalEvent: $event })">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4v12M4 10h12" /></svg>
        </button>
        <button type="button" aria-label="Zoom out" @click="state.map.zoomOut({}, { originalEvent: $event })">
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12" /></svg>
        </button>
        <button type="button" aria-label="Show the whole area again" @click="emit('reset')">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" />
          </svg>
        </button>
      </div>
      <MapFailed v-if="hasFailed" @retry="tryAgain" />
    </template>
    <p v-else-if="state.kind === 'unsupported'" class="unsupported" role="alert">
      <strong>The map can’t be drawn here.</strong>
      It needs WebGL 2, which this browser doesn’t have or has turned off. Try an up-to-date Firefox, Chrome or Safari,
      or turn on hardware acceleration in the browser’s settings.
    </p>
  </div>
</template>

<style scoped>
.map-frame {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  isolation: isolate;
}
.map {
  position: absolute;
  inset: 0;
}
.buttons {
  position: absolute;
  /* `controlsBox` in camera.ts keeps names and pins away from here. */
  left: 10px;
  bottom: 10px;
  display: grid;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  overflow: hidden;
}
.buttons button {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--ink);
  cursor: pointer;
}
.buttons button + button {
  border-top: 1px solid var(--line);
}
.buttons button:hover {
  background: var(--surface-2);
}
.buttons button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -3px;
}
.buttons svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.unsupported {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  gap: 0.5em;
  margin: auto;
  padding: 24px;
  max-width: 34em;
  text-align: center;
  color: var(--ink);
  font: 1rem/1.5 var(--font-body);
}
.unsupported strong {
  font: 1.5rem/1.2 var(--font-display);
}

.map :deep(.maplibregl-ctrl-attrib) {
  background: color-mix(in srgb, var(--surface) 78%, transparent);
  color: var(--ink-soft);
  font: 11px/1.6 var(--font-body);
}
.map :deep(.maplibregl-ctrl-attrib a) {
  color: inherit;
}
.map :deep(.maplibregl-canvas:focus-visible) {
  outline: 3px solid var(--accent);
  outline-offset: -3px;
}
</style>
