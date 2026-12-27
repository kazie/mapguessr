<script setup lang="ts">
/** A map's scale bar, filled from the left. */
defineProps<{ share: number }>()
</script>

<template>
  <div class="scale-bar" aria-hidden="true">
    <div class="fill" :style="{ clipPath: `inset(0 ${(1 - share) * 100}% 0 0)` }"></div>
  </div>
</template>

<style scoped>
.scale-bar {
  --segment: 10%;
  height: 0.625rem;
  border: 1px solid currentColor;
  background: var(--surface);
}

.fill {
  height: 100%;
  transition: clip-path 0.1s linear;
  background:
    repeating-linear-gradient(90deg, currentColor 0 var(--segment), transparent 0 calc(2 * var(--segment))) top / 100%
      50% no-repeat,
    repeating-linear-gradient(90deg, transparent 0 var(--segment), currentColor 0 calc(2 * var(--segment))) bottom /
      100% 50% no-repeat;
}
</style>
