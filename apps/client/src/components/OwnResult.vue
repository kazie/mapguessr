<script setup lang="ts">
import type { RoundResult } from '@mapguessr/shared'
import { computed } from 'vue'
import { formatMiss, pointsBreakdown } from '@/lib/format.ts'
import CountUp from './CountUp.vue'

const { result } = defineProps<{ result: RoundResult; counting: { from: number; until: number } }>()
const breakdown = computed(() => pointsBreakdown(result.points))
</script>

<template>
  <section class="own" aria-label="Your result">
    <p class="figure">{{ formatMiss(result.distanceKm) }}</p>
    <template v-if="result.pin">
      <p class="figure points">
        +<CountUp :value="result.points.total" v-bind="counting" /> <span class="unit">points</span>
      </p>
      <p v-if="breakdown" class="note soft">{{ breakdown }}</p>
    </template>
    <p v-else class="note soft">Without a pin there are no points.</p>
  </section>
</template>

<style scoped>
.own {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0.125rem 1.25rem;
}

.figure {
  font-family: var(--font-display);
  font-size: 1.75rem;
  font-weight: 700;
  line-height: 1.2;
}

.points {
  color: var(--accent);
}

.unit {
  color: var(--ink-soft);
  font-size: 1rem;
  font-weight: 400;
}

.note {
  flex-basis: 100%;
  font-size: 0.9375rem;
}
</style>
