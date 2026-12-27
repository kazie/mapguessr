<script setup lang="ts">
import type { Ranked } from '@mapguessr/shared'
import { formatNumber } from '@/lib/format.ts'
import PlayerName from './PlayerName.vue'

defineProps<{ ranking: readonly Ranked[]; youId: string | null }>()
</script>

<template>
  <ol>
    <li v-for="player in ranking" :key="player.id" :class="{ you: player.id === youId }">
      <span class="place numeric">{{ player.place }}</span>
      <PlayerName :player />
      <span class="score numeric">{{ formatNumber(player.score) }}</span>
    </li>
  </ol>
</template>

<style scoped>
li {
  display: grid;
  grid-template-columns: 1.75rem minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.75rem;
  min-height: 2.75rem;
  padding-inline-end: 0.5rem;
  border-bottom: 1px solid var(--line);
}

.you {
  box-shadow: inset 0.25rem 0 var(--accent);
  background: var(--surface-2);
}

.place {
  text-align: end;
  font-family: var(--font-display);
  font-weight: 700;
}

.score {
  font-weight: 700;
}
</style>
