<script setup lang="ts">
/** How many places someone moved: up is positive. */
defineProps<{ places: number }>()
</script>

<template>
  <span class="change numeric" :class="places > 0 ? 'up' : 'down'">
    <template v-if="places !== 0">
      <svg viewBox="0 0 10 10" aria-hidden="true"><path :d="places > 0 ? 'M5 1l4 8H1z' : 'M5 9l4-8H1z'" /></svg>
      <span class="visually-hidden">{{ places > 0 ? 'up' : 'down' }}</span>{{ Math.abs(places) }}
    </template>
  </span>
</template>

<style scoped>
.change {
  font-size: 0.8125em;
}

svg {
  width: 0.7em;
  height: 0.7em;
  margin-inline-end: 0.15em;
  fill: currentColor;
}

.up {
  color: var(--good);
}

.down {
  color: var(--bad);
}
</style>
