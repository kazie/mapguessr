<script setup lang="ts">
import type { PhaseOf, RoomView } from '@mapguessr/shared'
import { computed } from 'vue'
import CheckMark from './CheckMark.vue'
import PlayerName from './PlayerName.vue'

const { players, phase } = defineProps<{
  players: RoomView['players']
  phase: Pick<PhaseOf<'guess'>, 'playingIds' | 'lockedIds'>
}>()

const isCrowd = computed(() => phase.playingIds.length > 12)
const rows = computed(() => {
  const all = players
    .filter(({ id }) => phase.playingIds.includes(id))
    .map((player) => ({ player, locked: phase.lockedIds.includes(player.id) }))
  // A long list may not fit on a TV. What gets cut off is then someone nobody is waiting for.
  return isCrowd.value ? all.sort((a, b) => Number(a.locked) - Number(b.locked)) : all
})
</script>

<template>
  <ul class="players" :class="{ crowd: isCrowd }">
    <li v-for="{ player, locked } in rows" :key="player.id" :class="{ locked }">
      <PlayerName :player />
      <span v-if="locked" class="state"><CheckMark /><span class="visually-hidden">Locked in</span></span>
      <span v-else class="state soft">{{ player.connected ? 'Thinking' : 'Away' }}</span>
    </li>
  </ul>
</template>

<style scoped>
.players {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 13rem), 1fr));
  column-gap: 2rem;
  align-content: start;
}

li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  min-width: 0;
  min-height: 2.5rem;
  border-bottom: 1px solid var(--line);
}

.crowd {
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 9.5rem), 1fr));
  column-gap: 1.25rem;
  font-size: 0.9375rem;
}

.crowd li {
  min-height: 1.875rem;
}

.locked {
  font-weight: 700;
}

.state {
  display: flex;
  font-size: 0.9375rem;
}

.locked .state {
  color: var(--good);
  font-size: 1.25rem;
}
</style>
