<script setup lang="ts">
import type { ClientMessage, PhaseOf, RoomView } from '@mapguessr/shared'
import { computed } from 'vue'
import AnswerNotes from '@/components/AnswerNotes.vue'
import OwnResult from '@/components/OwnResult.vue'
import PlayerName from '@/components/PlayerName.vue'
import RevealHeading from '@/components/RevealHeading.vue'
import RevealStage from '@/components/RevealStage.vue'
import StandingsList from '@/components/StandingsList.vue'
import TimerBar from '@/components/TimerBar.vue'
import { formatMiss, formatNumber } from '@/lib/format.ts'
import { useReveal } from './useReveal.ts'

const { view, phase } = defineProps<{ view: RoomView; phase: PhaseOf<'reveal'>; isHost: boolean }>()
defineEmits<{ send: [message: ClientMessage]; dispute: [questionId: string] }>()

const { pins, reached, landed, closest, standings, counting, isLast, nextLabel } = useReveal(
  () => view,
  () => phase,
)
const yourResult = computed(() => phase.results.find(({ playerId }) => playerId === view.youId))
/** For screen readers, in step with the map. The points on screen count up, which would be read out number by number. */
const spoken = computed(() => {
  if (!reached('truth')) return ''
  const answer = `The answer is ${phase.question.place.label}.`
  const result = yourResult.value
  if (!reached('points') || !result) return answer
  return `${answer} You: ${formatMiss(result.distanceKm)}, ${formatNumber(result.points.total)} points.`
})
</script>

<template>
  <main class="reveal">
    <p class="visually-hidden" role="status">{{ spoken }}</p>
    <RevealStage
      :frame="phase.frame"
      :globe="view.settings.globe"
      :place="phase.question.place"
      :pins
      :started-at="phase.startedAt"
    />
    <div class="side">
      <div class="scroll">
        <RevealHeading :phase :has-pins="pins.length > 0" :landed :answered="reached('truth')" />

        <template v-if="reached('points')">
          <OwnResult v-if="yourResult" :result="yourResult" :counting />
          <p v-if="closest && (pins.length > 1 || closest.id !== view.youId)" class="closest">
            Closest: <PlayerName :player="closest" />
            <span class="numeric">{{ formatMiss(closest.distanceKm) }}</span>
          </p>
        </template>

        <template v-if="reached('done')">
          <AnswerNotes :question="phase.question" @dispute="$emit('dispute', phase.question.id)" />
          <section v-if="standings.some(({ player }) => player.id !== view.youId)" aria-label="Standings">
            <h2>Standings</h2>
            <StandingsList :standings settled :you-id="view.youId" />
          </section>
        </template>
      </div>

      <footer v-if="isHost || reached('done')" class="next">
        <TimerBar
          v-if="reached('done') && phase.nextAt !== null"
          :label="nextLabel"
          :from="counting.until"
          :until="phase.nextAt"
        />
        <button
          v-if="isHost"
          type="button"
          class="button primary"
          :disabled="!reached('done')"
          @click="$emit('send', { type: 'next' })"
        >
          {{ isLast ? 'Show the final result' : 'Next question' }}
        </button>
        <p v-else-if="phase.nextAt === null" class="soft">The host moves the game on.</p>
      </footer>
    </div>
  </main>
</template>

<style scoped>
.reveal {
  display: grid;
  grid-template-rows: minmax(0, 11fr) minmax(0, 10fr);
  height: 100dvh;
}

.side {
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto;
  min-width: 0;
  border-top: 1px solid var(--ink-soft);
  background: var(--surface);
}

.scroll {
  display: grid;
  align-content: start;
  gap: 0.75rem;
  overflow-y: auto;
  padding: 0.75rem 1rem 1rem;
}

.scroll > * {
  min-width: 0;
}

.closest {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

h2 {
  margin-block: 0.5rem;
  font-size: 1.25rem;
}

.next {
  display: grid;
  gap: 0.5rem;
  padding: 0.625rem 1rem max(0.625rem, env(safe-area-inset-bottom));
  border-top: 1px solid var(--line);
}

@media (min-width: 48rem) {
  .reveal {
    grid-template: minmax(0, 1fr) / minmax(0, 1fr) clamp(20rem, 32vw, 27rem);
  }

  .side {
    border-top: 0;
  }

  .scroll {
    padding: 1.25rem;
  }

  .next {
    padding: 0.875rem 1.25rem;
  }
}
</style>
