<script setup lang="ts">
import type { Ranked } from '@mapguessr/shared'
import { computed } from 'vue'
import { formatNumber, ordinal } from '@/lib/format.ts'
import PlayerName from './PlayerName.vue'

/** The podium, drawn like the mountain charts in old atlases: the higher the score, the higher the summit. */
const { summits } = defineProps<{ summits: readonly Ranked[] }>()

const LOWEST = 0.35
/** Scores often end close together. This makes the gaps between them visible. */
const STEEPNESS = 3

/** Second, first, third: the winner stands in the middle. */
const peaks = computed(() => {
  const best = summits[0]?.score ?? 0
  const [first, second, third] = summits.map((summit) => ({
    ...summit,
    height: LOWEST + (1 - LOWEST) * (best > 0 ? summit.score / best : 0) ** STEEPNESS,
  }))
  return [second, first, third].filter((peak) => peak !== undefined)
})
</script>

<template>
  <ol class="summits">
    <li v-for="peak in peaks" :key="peak.id" :style="{ '--height': peak.height }" :class="{ first: peak.place === 1 }">
      <div class="flag">
        <span class="place">{{ ordinal(peak.place) }}</span>
        <PlayerName :player="peak" />
        <span class="numeric">{{ formatNumber(peak.score) }}</span>
      </div>
      <svg class="peak" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path class="rock" d="M0 100L18 71 27 74 50 0 66 38 73 35 100 100z" />
        <path class="shade" d="M50 0L66 38 73 35 100 100H58L63 72 52 48z" />
      </svg>
    </li>
  </ol>
</template>

<style scoped>
.summits {
  display: grid;
  grid-auto-columns: minmax(0, 1fr);
  grid-auto-flow: column;
  grid-template-rows: minmax(0, 1fr);
  align-items: end;
  height: var(--summits-height, 17rem);
  border-bottom: 2px solid var(--ink);
}

li {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  height: calc(5.5rem + (100% - 5.5rem) * var(--height));
}

.flag {
  display: grid;
  justify-items: center;
  align-content: end;
  min-width: 0;
  height: 5.5rem;
  padding-inline: 0.25rem;
  padding-bottom: 0.25rem;
  line-height: 1.25;
}

.place {
  font-family: var(--font-display);
  font-size: 1.25rem;
  font-weight: 700;
}

.first .place {
  color: var(--accent);
  font-size: 1.75rem;
}

.peak {
  width: 100%;
  height: 100%;
  min-height: 0;
}

.rock {
  fill: var(--line);
}

.shade {
  fill: var(--ink-soft);
}

.first .rock {
  fill: color-mix(in oklab, var(--accent) 35%, var(--line));
}

.first .shade {
  fill: var(--accent);
}
</style>
