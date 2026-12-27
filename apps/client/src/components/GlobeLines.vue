<script setup lang="ts">
import { graticulePath } from '@/lib/graticule.ts'

/** An empty globe: the map before anything is drawn on it. */
const path = graticulePath({ lat: 32, lon: -20 })
</script>

<template>
  <svg class="globe" viewBox="-1.01 -1.01 2.02 2.02" aria-hidden="true">
    <circle r="1" class="edge" />
    <path :d="path" />
  </svg>
</template>

<style scoped>
.globe {
  display: block;
  aspect-ratio: 1;
  fill: none;
  stroke: var(--line);
}

.globe path,
.edge {
  stroke-width: 1px;
  vector-effect: non-scaling-stroke;
}

.edge {
  fill: var(--surface);
  stroke: var(--ink-soft);
}
</style>
