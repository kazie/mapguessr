<script setup lang="ts">
import type { ClientMessage, PhaseOf, RoomView } from '@mapguessr/shared'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import FinalList from '@/components/FinalList.vue'
import SummitChart from '@/components/SummitChart.vue'
import { onlyScoreLine, winnerLine } from '@/lib/finalRanking.ts'

const { view, phase } = defineProps<{ view: RoomView; phase: PhaseOf<'final'>; isHost: boolean }>()
defineEmits<{ send: [message: ClientMessage] }>()

const alone = computed(() => (phase.ranking.length === 1 ? phase.ranking[0] : undefined))
</script>

<template>
  <main class="final">
    <h1>{{ winnerLine(phase.ranking) }}</h1>
    <p v-if="alone" class="alone">{{ onlyScoreLine(alone, view.youId) }}</p>
    <template v-else-if="phase.ranking.length > 1">
      <SummitChart :summits="phase.ranking.slice(0, 3)" />
      <FinalList :ranking="phase.ranking" :you-id="view.youId" />
    </template>
    <footer class="actions">
      <button v-if="isHost" type="button" class="button primary" @click="$emit('send', { type: 'to-lobby' })">
        Play again
      </button>
      <p v-else class="soft">The host can start another game.</p>
      <RouterLink class="button" :to="`/game/${phase.gameId}`" target="_blank"
        >See all questions and answers</RouterLink
      >
    </footer>
  </main>
</template>

<style scoped>
.final {
  display: grid;
  align-content: start;
  gap: 1.25rem;
  min-height: 100dvh;
  max-width: 44rem;
  margin-inline: auto;
  padding: max(1.5rem, env(safe-area-inset-top)) 1rem 0;
}

h1 {
  font-size: clamp(2rem, 8vw, 3.25rem);
  overflow-wrap: anywhere;
}

.alone {
  font-size: 1.5rem;
  overflow-wrap: anywhere;
}

.actions {
  position: sticky;
  bottom: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
  padding-block: 0.75rem max(0.75rem, env(safe-area-inset-bottom));
  border-top: 1px solid var(--line);
  background: var(--bg);
}
</style>
