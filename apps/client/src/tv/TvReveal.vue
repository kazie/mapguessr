<script setup lang="ts">
import type { PhaseOf, RoomView } from '@mapguessr/shared'
import RevealHeading from '@/components/RevealHeading.vue'
import RevealStage from '@/components/RevealStage.vue'
import StandingsList from '@/components/StandingsList.vue'
import TimerBar from '@/components/TimerBar.vue'
import { useReveal } from '@/phases/useReveal.ts'

const ROWS_THAT_FIT = 6

const { view, phase } = defineProps<{ view: RoomView; phase: PhaseOf<'reveal'> }>()
const { pins, reached, landed, standings, counting, nextLabel } = useReveal(
  () => view,
  () => phase,
)
</script>

<template>
  <main class="tv-reveal">
    <RevealStage
      :frame="phase.frame"
      :globe="view.settings.globe"
      :place="phase.question.place"
      :pins
      :started-at="phase.startedAt"
      :controls="false"
    />
    <div class="side">
      <RevealHeading :phase :has-pins="pins.length > 0" :landed :answered="reached('truth')" tv />
      <p v-if="reached('done')" class="explanation">{{ phase.question.explanation }}</p>
      <StandingsList
        v-if="reached('points')"
        :standings
        :settled="reached('done')"
        :limit="ROWS_THAT_FIT"
        :you-id="null"
        compact
      />
      <TimerBar
        v-if="reached('done') && phase.nextAt !== null"
        class="next"
        :label="nextLabel"
        :from="counting.until"
        :until="phase.nextAt"
      />
    </div>
  </main>
</template>

<style scoped>
.tv-reveal {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
  height: 100dvh;
}

.side {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  padding: 1.75rem 2rem;
}

.explanation {
  display: -webkit-box;
  flex: none;
  overflow: hidden;
  font-size: 1.125rem;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 6;
  line-clamp: 6;
}

.next {
  margin-top: auto;
}
</style>
