<script setup lang="ts">
/** Lies over the map's place when there is no map to see there. */
defineProps<{ busy?: boolean }>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <div class="failed" role="alert">
    <p>The map didn’t load. Check your connection.</p>
    <button type="button" class="button primary" :disabled="busy" @click="$emit('retry')">Try again</button>
  </div>
</template>

<style scoped>
.failed {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  display: grid;
  justify-items: center;
  gap: 14px;
  width: max-content;
  max-width: min(22em, 100% - 32px);
  padding: 20px 24px;
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  color: var(--ink);
  text-align: center;
  text-wrap: balance;
  font: calc(1.05rem * var(--mark-scale, 1)) / 1.4 var(--font-body);
}
</style>
