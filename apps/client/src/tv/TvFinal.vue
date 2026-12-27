<script setup lang="ts">
import type { Ranked } from '@mapguessr/shared'
import FinalList from '@/components/FinalList.vue'
import SummitChart from '@/components/SummitChart.vue'
import { winnerLine } from '@/lib/finalRanking.ts'

const ROWS_IN_COLUMN = 9

defineProps<{ ranking: readonly Ranked[] }>()
</script>

<template>
  <main class="tv-final" :class="{ crowd: ranking.length > 3 + ROWS_IN_COLUMN }" :style="{ '--rows': ROWS_IN_COLUMN }">
    <h1>{{ winnerLine(ranking) }}</h1>
    <SummitChart v-if="ranking.length > 0" class="summits" :summits="ranking.slice(0, 3)" />
    <FinalList v-if="ranking.length > 3" class="rest" :ranking="ranking.slice(3)" :you-id="null" />
  </main>
</template>

<style scoped>
.tv-final {
  display: grid;
  grid-template: auto minmax(0, 1fr) / minmax(0, 3fr) minmax(0, 2fr);
  gap: 2rem 4rem;
  height: 100dvh;
  padding: 3rem 4rem;
}

.crowd {
  grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
}

h1 {
  grid-column: 1 / -1;
  font-size: 5rem;
  overflow-wrap: anywhere;
}

.summits {
  --summits-height: min(100%, 25rem);
  align-self: end;
  font-size: 1.5rem;
}

.rest {
  align-self: center;
  display: grid;
  grid-auto-flow: column;
  grid-template-rows: repeat(var(--rows), auto);
  grid-auto-columns: minmax(0, 1fr);
  column-gap: 2rem;
}
</style>
