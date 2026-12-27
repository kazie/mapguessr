<script setup lang="ts">
import type { PlayerView } from '@mapguessr/shared'
import { pinColor } from '@/themes/index.ts'

defineProps<{ player: Pick<PlayerView, 'name' | 'color'> }>()
</script>

<template>
  <span class="player">
    <svg class="pin" viewBox="0 0 14 18" aria-hidden="true">
      <path :fill="pinColor(player.color)" d="M7 .8A6 6 0 0 0 1 6.9C1 11.2 7 17.2 7 17.2s6-6 6-10.3A6 6 0 0 0 7 .8z" />
    </svg>
    <span class="name" :title="player.name">{{ player.name }}</span>
  </span>
</template>

<style scoped>
.player {
  display: inline-flex;
  align-items: center;
  gap: 0.5em;
  min-width: 0;
  max-width: 100%;
}

.pin {
  flex: none;
  width: 0.85em;
  height: 1.1em;
  overflow: visible;
  stroke: var(--ink);
  stroke-width: 1;
}

.name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
