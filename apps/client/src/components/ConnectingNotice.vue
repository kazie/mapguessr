<script setup lang="ts">
import NoticePage from './NoticePage.vue'
</script>

<template>
  <NoticePage title="Connecting" class="late">
    <p role="status">Still trying to reach the game. Check your connection if this takes long.</p>
  </NoticePage>
</template>

<style scoped>
/* A normal connection is there before this appears. */
.late {
  animation: appear 0.3s 0.6s backwards;
}

@keyframes appear {
  from {
    opacity: 0;
  }
}
</style>
