<script setup lang="ts">
import type { Recap } from '@mapguessr/shared'
import { computed, useId } from 'vue'
import { formatMiss, formatNumber } from '@/lib/format.ts'
import { RevealMap } from '@/lib/maps.ts'
import { revealPins } from '@/lib/revealPins.ts'
import AnswerNotes from './AnswerNotes.vue'
import PlayerName from './PlayerName.vue'

const { round, players } = defineProps<{
  round: Recap['rounds'][number]
  number: number
  players: Recap['players']
  open: boolean
}>()
defineEmits<{ toggle: []; dispute: [] }>()

const id = useId()
const pins = computed(() => revealPins(round.results, players))
const closestFirst = computed(() => {
  const playerOf = new Map(players.map((player) => [player.id, player]))
  return [...round.results].reverse().flatMap((result) => {
    const player = playerOf.get(result.playerId)
    return player ? [{ player, result }] : []
  })
})
</script>

<template>
  <h2>
    <button type="button" :aria-expanded="open" :aria-controls="id" @click="$emit('toggle')">
      <span class="number numeric">{{ number }}</span>
      <span>{{ round.question.question }} <strong v-if="round.double" class="double">Double points</strong></span>
      <svg class="arrow" :class="{ open }" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 5.5l5 5 5-5" /></svg>
    </button>
  </h2>
  <div v-if="open" :id class="details">
    <!-- A reveal that started long ago shows its end state. -->
    <div class="chequered-edge map">
      <RevealMap
        :frame="round.frame"
        :globe="false"
        :place="round.question.place"
        :pins
        :started-at="0"
        :now="Number.MAX_SAFE_INTEGER"
      />
    </div>
    <div class="facts">
      <h3>{{ round.question.place.label }}</h3>
      <ol>
        <li v-for="{ player, result } in closestFirst" :key="player.id">
          <PlayerName :player />
          <span class="numeric soft">{{ formatMiss(result.distanceKm) }}</span>
          <span class="numeric points">{{ formatNumber(result.points.total) }}</span>
        </li>
      </ol>
      <AnswerNotes :question="round.question" @dispute="$emit('dispute')" />
    </div>
  </div>
</template>

<style scoped>
h2 {
  border-top: 1px solid var(--ink-soft);
  font-size: 1.1875rem;
}

h2 button {
  display: grid;
  grid-template-columns: 2rem 1fr auto;
  align-items: baseline;
  width: 100%;
  padding: 0.875rem 0;
  border: 0;
  background: none;
  font: inherit;
  text-align: start;
  cursor: pointer;
}

.number {
  color: var(--ink-soft);
}

.double {
  color: var(--accent);
}

.arrow {
  align-self: center;
  width: 1rem;
  height: 1rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
}

.arrow.open {
  transform: rotate(180deg);
}

.details {
  display: grid;
  gap: 1rem 2rem;
  padding-bottom: 1.5rem;
}

.map {
  height: min(60vh, 28rem);
}

.facts {
  display: grid;
  align-content: start;
  gap: 0.75rem;
  min-width: 0;
}

h3 {
  font-size: 1.625rem;
  overflow-wrap: anywhere;
}

li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto 4rem;
  gap: 0.75rem;
  padding-block: 0.375rem;
  border-top: 1px solid var(--line);
}

.points {
  font-weight: 700;
  text-align: end;
}

@media (min-width: 60rem) {
  .details {
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  }

  .map {
    height: 34rem;
  }
}
</style>
