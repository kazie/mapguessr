<script setup lang="ts">
import type { ClientMessage, PhaseOf } from '@mapguessr/shared'
import GlobeLines from '@/components/GlobeLines.vue'
import RoundHeading from '@/components/RoundHeading.vue'
import TimerBar from '@/components/TimerBar.vue'

/** The host's controls, a player's phone and the TV share this screen. */
defineProps<{ phase: PhaseOf<'read'>; isHost: boolean }>()
defineEmits<{ send: [message: ClientMessage] }>()
</script>

<template>
  <main class="read">
    <GlobeLines class="lines" />
    <RoundHeading :round="phase.round" />
    <h1 class="question" :class="{ long: phase.question.question.length > 110 }">{{ phase.question.question }}</h1>
    <TimerBar
      v-if="phase.opensAt !== null"
      class="opens"
      label="Map opens in"
      :from="phase.startedAt"
      :until="phase.opensAt"
    />
    <div v-else-if="isHost" class="opens host">
      <button type="button" class="button primary" @click="$emit('send', { type: 'open-map' })">Open the map</button>
      <p class="soft">Read the question aloud first. The clock starts when the map opens.</p>
    </div>
    <p v-else class="opens soft">The host opens the map.</p>
  </main>
</template>

<style scoped>
.read {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: grid;
  grid-template-rows: auto 1fr auto;
  gap: 1.5rem;
  min-height: 100dvh;
  padding: max(1.25rem, env(safe-area-inset-top)) clamp(1.25rem, 6vw, 6rem) max(1.5rem, env(safe-area-inset-bottom));
}

.lines {
  position: absolute;
  z-index: -1;
  top: 50%;
  right: 0;
  width: max(150vw, 130vh);
  opacity: 0.6;
  transform: translate(38%, -42%);
}

.question {
  align-self: center;
  max-width: 22ch;
  font-size: clamp(2.625rem, 6vw, 4.5rem);
}

.long {
  max-width: 32ch;
  font-size: clamp(1.625rem, 4.2vw, 3.25rem);
}

.opens {
  max-width: 36rem;
  font-size: 1.125rem;
}

.host {
  display: grid;
  justify-items: start;
  gap: 0.75rem;
}
</style>
