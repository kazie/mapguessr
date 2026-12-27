<script setup lang="ts">
import { computed } from 'vue'
import { useNow } from '@/connection/serverClock.ts'
import ScaleBar from './ScaleBar.vue'

const { from, until, label } = defineProps<{ from: number; until: number; label: string; urgent?: boolean }>()

const now = useNow()
/** Changes ten times a second instead of on every frame. The bar's transition fills the gaps. */
const tenthsLeft = computed(() => Math.max(0, Math.ceil((until - now.value) / 100)))
const shareLeft = computed(() => Math.min(1, (tenthsLeft.value * 100) / (until - from)))
const secondsLeft = computed(() => Math.ceil(tenthsLeft.value / 10))
</script>

<template>
  <div class="timer" :class="{ urgent }" role="timer">
    <span class="label">{{ label }}</span>
    <ScaleBar class="bar" :share="shareLeft" />
    <span class="seconds numeric">{{ secondsLeft }}<span class="unit"> s</span></span>
  </div>
</template>

<style scoped>
.timer {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 0.75rem;
}

.label {
  color: var(--ink-soft);
}

.seconds {
  min-width: 2.5ch;
  font-size: 1.375rem;
  font-weight: 700;
  line-height: 1;
  text-align: end;
}

.unit {
  font-size: 0.75em;
}

.urgent {
  padding: 0.25rem 0.75rem;
  border-radius: var(--radius);
  background: var(--bad);
  color: var(--surface);
}

.urgent .label {
  color: inherit;
  font-weight: 700;
}

.urgent .bar {
  background: none;
}

.urgent .seconds {
  font-size: 2.75rem;
  transform-origin: right;
  animation: beat 1s ease-out infinite;
}

@keyframes beat {
  from {
    transform: scale(1.15);
  }
}
</style>
