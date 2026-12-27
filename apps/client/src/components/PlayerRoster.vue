<script setup lang="ts">
import type { ClientMessage, RoomView } from '@mapguessr/shared'
import { computed, shallowRef } from 'vue'
import { plural } from '@/lib/format.ts'
import { vFocus } from '@/lib/vFocus.ts'
import NameForm from './NameForm.vue'
import PlayerName from './PlayerName.vue'

const { view, isHost } = defineProps<{ view: RoomView; isHost: boolean }>()
const emit = defineEmits<{ send: [message: ClientMessage] }>()

type Editing = { kind: 'rename' } | { kind: 'remove'; playerId: string }
const editing = shallowRef<Editing | null>(null)

const rows = computed(() =>
  view.players.map((player) => ({
    player,
    isYou: player.id === view.youId,
    notes: [
      player.id === view.youId && 'you',
      player.id === view.hostId && 'host',
      !player.plays && 'not playing',
      !player.connected && 'away',
    ]
      .filter((note) => note !== false)
      .join(', '),
  })),
)
const playing = computed(() => view.players.filter(({ plays }) => plays).length)

function rename(name: string) {
  emit('send', { type: 'join', name })
  editing.value = null
}
function remove(playerId: string) {
  emit('send', { type: 'kick', playerId })
  editing.value = null
}
</script>

<template>
  <section aria-label="Players">
    <h2>{{ plural(playing, 'player') }}</h2>
    <ul>
      <li v-for="{ player, isYou, notes } in rows" :key="player.id">
        <NameForm
          v-if="isYou && editing?.kind === 'rename'"
          class="rename"
          :name="player.name"
          action="Save"
          @submit="rename"
        />
        <div v-else-if="editing?.kind === 'remove' && editing.playerId === player.id" class="row">
          <span class="ask">Remove {{ player.name }}?</span>
          <button v-focus type="button" class="button" @click="editing = null">Keep</button>
          <button type="button" class="button primary" @click="remove(player.id)">Remove</button>
        </div>
        <div v-else class="row">
          <PlayerName :player class="who" :class="{ away: !player.connected }" />
          <span class="soft notes">{{ notes }}</span>
          <button v-if="isYou" type="button" class="text-button" @click="editing = { kind: 'rename' }">Rename</button>
          <button
            v-else-if="isHost"
            type="button"
            class="text-button"
            :aria-label="`Remove ${player.name}`"
            @click="editing = { kind: 'remove', playerId: player.id }"
          >
            Remove
          </button>
        </div>
      </li>
    </ul>
    <button type="button" class="text-button" @click="$emit('send', { type: 'leave' })">Leave this game</button>
  </section>
</template>

<style scoped>
h2 {
  margin-bottom: 0.375rem;
  font-size: 1.375rem;
}

li {
  border-top: 1px solid var(--line);
}

li:last-child {
  border-bottom: 1px solid var(--line);
}

.row {
  display: flex;
  align-items: center;
  gap: 0.625rem;
  min-height: 3.25rem;
}

.rename {
  padding-block: 0.5rem;
}

.who {
  flex: 0 1 auto;
  font-size: 1.125rem;
  font-weight: 600;
}

.away {
  opacity: 0.6;
}

.notes {
  flex: 1 0 auto;
}

.ask {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row > button {
  flex: none;
}
</style>
