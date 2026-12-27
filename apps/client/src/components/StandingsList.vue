<script setup lang="ts">
import { computed } from 'vue'
import { formatMiss, formatNumber } from '@/lib/format.ts'
import { byRank, type Standing } from '@/lib/standings.ts'
import ChangeMark from './ChangeMark.vue'
import PlayerName from './PlayerName.vue'

const {
  standings,
  settled,
  limit = Infinity,
} = defineProps<{
  standings: readonly Standing[]
  /** False shows the ranking from before the round, with this round's points next to it. */
  settled: boolean
  youId: string | null
  limit?: number
  /** One line for each player, for screens where the list can't scroll. */
  compact?: boolean
}>()

const rows = computed(() =>
  byRank(standings, settled ? 'after' : 'before')
    .slice(0, limit)
    .map(({ player, result, before, after, climbed }) => ({
      player,
      result,
      rank: settled ? after : before,
      climbed: settled ? climbed : 0,
    })),
)
const hidden = computed(() => standings.length - rows.value.length)
</script>

<template>
  <div>
    <TransitionGroup tag="ol" name="reorder" class="standings" :class="{ compact }">
      <li v-for="{ player, result, rank, climbed } in rows" :key="player.id" :class="{ you: player.id === youId }">
        <span class="place numeric">{{ rank.place }}</span>
        <PlayerName :player class="who" />
        <ChangeMark :places="climbed" />
        <span class="round numeric soft">
          <template v-if="result"
            >{{ formatMiss(result.distanceKm) }}, +{{ formatNumber(result.points.total) }}</template
          >
          <template v-else>Sat this one out</template>
        </span>
        <span class="score numeric">{{ formatNumber(rank.score) }}</span>
      </li>
    </TransitionGroup>
    <p v-if="hidden > 0" class="soft more">and {{ hidden }} more</p>
  </div>
</template>

<style scoped>
.standings {
  position: relative;
}

li {
  display: grid;
  grid-template: 'place who change score' 'place round round score' / 1.75rem minmax(0, max-content) 1fr auto;
  align-items: center;
  column-gap: 0.5rem;
  padding-block: 0.5rem;
  border-top: 1px solid var(--line);
}

.compact li {
  grid-template: 'place who change round score' / 1.75rem minmax(0, max-content) 1fr auto auto;
  padding-block: 0.25rem;
}

.you {
  box-shadow: inset 0.25rem 0 var(--accent);
  background: var(--surface-2);
}

.place {
  grid-area: place;
  text-align: end;
  font-family: var(--font-display);
  font-weight: 700;
}

.who {
  grid-area: who;
  font-weight: 600;
}

.round {
  grid-area: round;
  font-size: 0.875rem;
}

.score {
  grid-area: score;
  padding-inline-end: 0.5rem;
  font-size: 1.125rem;
  font-weight: 700;
}

.more {
  padding-block: 0.5rem 0;
  padding-inline-start: 2.25rem;
  border-top: 1px solid var(--line);
}

.reorder-move {
  transition: transform 0.9s cubic-bezier(0.2, 0.8, 0.2, 1);
}
</style>
