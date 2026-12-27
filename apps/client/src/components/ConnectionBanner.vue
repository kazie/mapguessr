<script setup lang="ts">
defineProps<{ reconnecting: boolean; paused?: boolean; error: string | null }>()
</script>

<template>
  <div class="banners" aria-live="assertive">
    <p v-if="reconnecting">Connection lost. Trying to get back in.</p>
    <p v-else-if="paused">Paused until a player is back.</p>
    <p v-if="error">{{ error }}</p>
  </div>
</template>

<style scoped>
/* Low on the screen, but above the buttons: the question and the clock at the top stay readable. */
.banners {
  position: fixed;
  z-index: 10;
  bottom: calc(8rem + env(safe-area-inset-bottom));
  left: 50%;
  display: grid;
  gap: 0.5rem;
  width: max-content;
  max-width: calc(100vw - 2rem);
  transform: translateX(-50%);
}

p {
  padding: 0.625rem 1rem;
  border-radius: var(--radius);
  background: var(--ink);
  color: var(--bg);
  box-shadow: var(--shadow);
  text-align: center;
}
</style>
