<script setup lang="ts">
import type { PhaseOf } from '@mapguessr/shared'
import RoundHeading from './RoundHeading.vue'
import TimerBar from './TimerBar.vue'

/** The question and the clock, above an open map. */
defineProps<{ phase: PhaseOf<'guess'> }>()
</script>

<template>
  <header class="bar">
    <div class="text">
      <RoundHeading :round="phase.round" />
      <h1>{{ phase.question.question }}</h1>
    </div>
    <TimerBar
      :label="phase.hurry ? 'Last seconds' : 'Time left'"
      :from="phase.startedAt"
      :until="phase.deadline"
      :urgent="phase.hurry"
    />
  </header>
</template>

<style scoped>
.bar {
  display: grid;
  gap: 0.375rem 2rem;
  padding: max(0.625rem, env(safe-area-inset-top)) 1rem 0.625rem;
  border-bottom: 1px solid var(--ink-soft);
  background: var(--surface);
}

.text {
  max-height: 34dvh;
  overflow-y: auto;
}

.text > p {
  font-size: 0.875rem;
}

h1 {
  font-size: clamp(1.125rem, 2.2vw, 1.625rem);
  text-wrap: pretty;
}

@media (min-width: 48rem) {
  .bar {
    grid-template-columns: 1fr minmax(16rem, 22rem);
    align-items: center;
  }
}
</style>
