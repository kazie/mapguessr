<script setup lang="ts">
import { FINAL_COUNTDOWN_MS, type ClientMessage, type PhaseOf, type RoomView } from '@mapguessr/shared'
import LockedList from '@/components/LockedList.vue'
import QuestionBar from '@/components/QuestionBar.vue'
import { waitingFor } from '@/lib/guessing.ts'

defineProps<{ view: RoomView; phase: PhaseOf<'guess'> }>()
defineEmits<{ send: [message: ClientMessage] }>()
</script>

<template>
  <main class="host-guess">
    <QuestionBar :phase />
    <section class="body" aria-label="Players">
      <h2>{{ waitingFor(view, phase) }}</h2>
      <LockedList :players="view.players" :phase />
    </section>
    <footer class="controls">
      <button type="button" class="button primary" :disabled="phase.hurry" @click="$emit('send', { type: 'hurry' })">
        {{ phase.hurry ? 'The last seconds are running' : `Hurry: ${FINAL_COUNTDOWN_MS / 1000} seconds left` }}
      </button>
      <p class="soft">You don't know the answer either. You see it when everyone does.</p>
    </footer>
  </main>
</template>

<style scoped>
.host-guess {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  height: 100dvh;
}

.body {
  overflow-y: auto;
  padding: 1rem clamp(1rem, 6vw, 6rem);
}

h2 {
  margin-bottom: 0.75rem;
  font-size: 1.375rem;
  overflow-wrap: anywhere;
}

.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1.25rem;
  padding: 0.75rem clamp(1rem, 6vw, 6rem) max(0.75rem, env(safe-area-inset-bottom));
  border-top: 1px solid var(--ink-soft);
  background: var(--surface);
}
</style>
