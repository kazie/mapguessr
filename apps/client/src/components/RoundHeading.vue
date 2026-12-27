<script setup lang="ts">
import type { RoundInfo } from '@mapguessr/shared'

defineProps<{ round: RoundInfo }>()
</script>

<template>
  <p class="round">
    <span class="numeric">Question {{ round.index + 1 }} of {{ round.count }}</span>
    <strong v-if="round.double" class="double">Double points</strong>
  </p>
</template>

<style scoped>
.round {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 0.75rem;
  color: var(--ink-soft);
}

.double {
  color: var(--accent);
}
</style>
