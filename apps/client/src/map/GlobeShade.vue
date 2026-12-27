<script setup lang="ts">
import type { Map as MapLibreMap } from 'maplibre-gl'
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { useTheme } from '@/themes/index.ts'
import { PALETTES } from '@/themes/palettes.ts'
import { globeEdgePx } from './camera.ts'
import { viewOf, viewportOf } from './mapCamera.ts'

/** Light, shadow and an edge for the globe, which MapLibre draws as a flat disc. */
const { map } = defineProps<{ map: MapLibreMap }>()

const size = ref('0px')
function follow(): void {
  size.value = `${2 * globeEdgePx(viewOf(map), viewportOf(map))}px`
}
follow()

const element = useTemplateRef('element')
onMounted(() => {
  // Over the map but under the pins, which MapLibre puts after its canvas.
  if (element.value) map.getCanvas().after(element.value)
})

map.on('move', follow)
map.on('resize', follow)
onBeforeUnmount(() => {
  element.value?.remove()
  map.off('move', follow)
  map.off('resize', follow)
})

const { theme } = useTheme()
const globe = computed(() => PALETTES[theme.value].map.globe)
</script>

<template>
  <!-- The inner element moves into the map. The outer one stays, so that Vue finds its place again. -->
  <div>
    <div
      ref="element"
      class="shade"
      :style="{ width: size, height: size, background: globe.shading, boxShadow: globe.edge }"
      aria-hidden="true"
    ></div>
  </div>
</template>

<style scoped>
.shade {
  position: absolute;
  left: 50%;
  top: 50%;
  border-radius: 50%;
  transform: translate(-50%, -50%);
  pointer-events: none;
}
</style>
