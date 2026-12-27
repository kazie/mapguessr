<script setup lang="ts">
import type { PhaseOf, RoomView } from '@mapguessr/shared'
import LockedList from '@/components/LockedList.vue'
import RoundHeading from '@/components/RoundHeading.vue'
import TimerBar from '@/components/TimerBar.vue'
import { waitingFor } from '@/lib/guessing.ts'
import { GuessMap } from '@/lib/maps.ts'

defineProps<{ view: RoomView; phase: PhaseOf<'guess'> }>()
</script>

<template>
  <main class="tv-guess">
    <div class="chequered-edge">
      <GuessMap
        :frame="phase.frame"
        :globe="view.settings.globe"
        :pin="null"
        :circle-km="null"
        :color="0"
        :controls="false"
        disabled
      />
    </div>
    <div class="side">
      <RoundHeading class="round" :round="phase.round" />
      <h1 :class="{ long: phase.question.question.length > 110 }">{{ phase.question.question }}</h1>
      <TimerBar
        class="clock"
        :label="phase.hurry ? 'Last seconds' : 'Time left'"
        :from="phase.startedAt"
        :until="phase.deadline"
        :urgent="phase.hurry"
      />
      <section class="players" aria-label="Players">
        <h2>{{ waitingFor(view, phase) }}</h2>
        <LockedList :players="view.players" :phase />
      </section>
    </div>
  </main>
</template>

<style scoped>
.tv-guess {
  display: grid;
  grid-template: minmax(0, 1fr) / minmax(0, 1.15fr) minmax(0, 1fr);
  height: 100dvh;
}

.side {
  display: grid;
  grid-template-rows: auto auto auto minmax(0, 1fr);
  gap: 1.5rem;
  min-width: 0;
  padding: 2rem 2.5rem;
}

.round {
  font-size: 1.375rem;
}

h1 {
  font-size: 2.875rem;
  text-wrap: pretty;
}

.long {
  font-size: 2.125rem;
}

.clock {
  font-size: 1.25rem;
}

.clock :deep(.seconds) {
  font-size: 4.5rem;
}

.clock.urgent :deep(.seconds) {
  font-size: 7rem;
}

.players {
  min-height: 0;
  overflow: hidden;
}

h2 {
  margin-bottom: 0.5rem;
  font-size: 1.5rem;
  overflow-wrap: anywhere;
}
</style>
