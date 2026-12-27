<script setup lang="ts">
defineProps<{ title: string }>()
</script>

<template>
  <main class="notice">
    <h1>{{ title }}</h1>
    <slot />
  </main>
</template>

<style scoped>
.notice {
  display: grid;
  align-content: center;
  justify-items: start;
  gap: 1rem;
  min-height: 100dvh;
  max-width: 34rem;
  margin-inline: auto;
  padding: 1.5rem;
}

h1 {
  font-size: clamp(1.75rem, 6vw, 2.75rem);
}
</style>
