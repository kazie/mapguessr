<script setup lang="ts">
import { pinColor } from '@/themes/index.ts'

defineProps<{ color: number }>()
</script>

<template>
  <svg class="pin" viewBox="0 0 30 40" aria-hidden="true">
    <ellipse class="shade" cx="15" cy="38" rx="6" ry="1.8" />
    <path class="body" :fill="pinColor(color)" d="M15 38C13 31 3 24.5 3 14.5a12 12 0 0 1 24 0C27 24.5 17 31 15 38Z" />
    <circle class="hole" cx="15" cy="14.5" r="4.2" />
  </svg>
</template>

<style scoped>
.pin {
  display: block;
  width: calc(30px * var(--mark-scale, 1));
  height: calc(40px * var(--mark-scale, 1));
  overflow: visible;
  filter: drop-shadow(0 1px 1.5px rgb(0 0 0 / 0.55));
}
.shade {
  fill: rgb(0 0 0 / 0.35);
}
.body {
  stroke: #fff;
  stroke-width: 2;
  stroke-linejoin: round;
}
.hole {
  fill: #fff;
}
</style>
