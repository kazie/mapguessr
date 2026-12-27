<script setup lang="ts">
import type { Recap } from '@mapguessr/shared'
import { computed, shallowRef } from 'vue'
import { RouterLink } from 'vue-router'
import DisputeDialog from './DisputeDialog.vue'
import FinalList from './FinalList.vue'
import RecapRound from './RecapRound.vue'

const { recap } = defineProps<{ recap: Recap }>()

const playedOn = computed(() => new Date(recap.finishedAt).toLocaleDateString('en', { dateStyle: 'long' }))

/** One at a time: every open round holds a map, and browsers allow only a few of those. */
const openRound = shallowRef<number | null>(0)
const disputedId = shallowRef<string | null>(null)
</script>

<template>
  <main class="recap">
    <header>
      <h1>All questions and answers</h1>
      <p class="soft">Played on {{ playedOn }}. <RouterLink to="/">Play a new game</RouterLink></p>
    </header>
    <section class="ranking" aria-label="Final result">
      <FinalList :ranking="recap.players" :you-id="null" />
    </section>
    <ol class="rounds">
      <li v-for="(round, index) in recap.rounds" :key="round.question.id">
        <RecapRound
          :round
          :number="index + 1"
          :players="recap.players"
          :open="openRound === index"
          @toggle="openRound = openRound === index ? null : index"
          @dispute="disputedId = round.question.id"
        />
      </li>
    </ol>
    <DisputeDialog v-if="disputedId !== null" :question-id="disputedId" @close="disputedId = null" />
  </main>
</template>

<style scoped>
.recap {
  display: grid;
  gap: 1.5rem;
  max-width: 76rem;
  margin-inline: auto;
  padding: 1.5rem clamp(1rem, 4vw, 3rem) 3rem;
}

h1 {
  font-size: clamp(1.875rem, 6vw, 3rem);
}

.ranking {
  max-width: 34rem;
  border-top: 1px solid var(--line);
}

.rounds {
  min-width: 0;
  border-bottom: 1px solid var(--ink-soft);
}
</style>
