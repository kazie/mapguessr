<script setup lang="ts">
import type { PhaseOf } from '@mapguessr/shared'
import type { RevealPin } from '@/lib/revealPins.ts'
import PlayerName from './PlayerName.vue'
import RoundHeading from './RoundHeading.vue'

/** The question with its answer, or before that the players whose pins have landed. */
defineProps<{
  phase: PhaseOf<'reveal'>
  hasPins: boolean
  landed: readonly RevealPin[]
  answered: boolean
  tv?: boolean
}>()
</script>

<template>
  <div class="heading" :class="{ tv }">
    <div>
      <RoundHeading :round="phase.round" />
      <p class="question" :class="{ brief: answered }">{{ phase.question.question }}</p>
    </div>
    <h1 v-if="answered">{{ phase.question.place.label }}</h1>
    <template v-else>
      <h1 class="soft">{{ hasPins ? 'Here come the pins' : 'Nobody placed a pin' }}</h1>
      <ul class="landed">
        <li v-for="pin in landed" :key="pin.id"><PlayerName :player="pin" /></li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.heading {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: inherit;
}

h1 {
  font-size: 1.75rem;
  overflow-wrap: anywhere;
}

/* The answer matters more by now, and a long question would push it out of sight. */
.brief {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}

.landed {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
}

li {
  max-width: 100%;
  animation: drop 0.4s ease-out;
}

@keyframes drop {
  from {
    opacity: 0;
    transform: translateY(-0.75em);
  }
}

.tv .question {
  font-size: 1.25rem;
}

.tv h1 {
  font-size: 2.375rem;
}

.tv .landed {
  flex-direction: column;
  flex-wrap: nowrap;
  gap: 0.375rem;
  font-size: 1.5rem;
}
</style>
