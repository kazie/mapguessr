<script setup lang="ts">
import type { LatLon } from '@mapguessr/shared'
import { Marker, type Map as MapLibreMap, type PositionAnchor } from 'maplibre-gl'
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'

/** Keeps its content at a place on the map. Behind the globe it is invisible, and out of reach. */
const {
  map,
  at,
  anchor,
  draggable = false,
} = defineProps<{
  map: MapLibreMap
  at: LatLon
  anchor: PositionAnchor
  draggable?: boolean
}>()
const emit = defineEmits<{ drag: [LatLon] }>()

const element = useTemplateRef('element')
let marker: Marker | undefined

onMounted(() => {
  if (!element.value) return
  const created = new Marker({
    element: element.value,
    anchor,
    draggable,
    opacityWhenCovered: 0,
    subpixelPositioning: true,
  })
  created.setLngLat([at.lon, at.lat]).addTo(map)
  created.on('drag', () => {
    const { lat, lng: lon } = created.getLngLat()
    if (draggable) emit('drag', { lat, lon })
    // MapLibre finishes a drag that began before `draggable` was taken away.
    else created.setLngLat([at.lon, at.lat])
  })
  marker = created
})
watch(
  () => [at.lon, at.lat] as const,
  ([lon, lat]) => marker?.setLngLat([lon, lat]),
)
watch(
  () => draggable,
  (now) => marker?.setDraggable(now),
)
onBeforeUnmount(() => marker?.remove())
</script>

<template>
  <!-- MapLibre moves the inner element into the map. The outer one stays, so that Vue finds its place again.
       No `:class` on the inner one: Vue would throw away the classes that MapLibre adds. -->
  <div class="holder">
    <div ref="element" class="mark"><slot /></div>
  </div>
</template>

<style scoped>
.holder {
  display: none;
}
/* Then the map underneath gets the touch. MapLibre sets the classes, and an inline style after each drag. */
.mark:not(.maplibregl-marker-draggable),
.mark.maplibregl-marker-covered {
  pointer-events: none !important;
}
</style>
