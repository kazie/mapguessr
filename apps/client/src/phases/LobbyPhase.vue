<script setup lang="ts">
import type { ClientMessage, PhaseOf, RoomView, Settings } from '@mapguessr/shared'
import { computed, ref, watch } from 'vue'
import InviteBox from '@/components/InviteBox.vue'
import PlayerRoster from '@/components/PlayerRoster.vue'
import SettingsForm from '@/components/SettingsForm.vue'
import SettingsSummary from '@/components/SettingsSummary.vue'
import ThemePicker from '@/components/ThemePicker.vue'
import { plural } from '@/lib/format.ts'
import { poolWarning } from '@/lib/poolWarning.ts'

const { view, phase, isHost } = defineProps<{
  view: RoomView
  phase: PhaseOf<'lobby'>
  isHost: boolean
}>()
const emit = defineEmits<{ send: [message: ClientMessage] }>()

// Shows a change at once, without waiting for the server.
const draft = ref(view.settings)
watch(
  () => view.settings,
  (settings) => {
    draft.value = settings
  },
)
function change(settings: Partial<Settings>) {
  draft.value = { ...draft.value, ...settings }
  emit('send', { type: 'settings', settings })
}

const warning = computed(() => poolWarning(phase.matching, view.settings.rounds))
const playing = computed(() => view.players.filter(({ plays }) => plays))
const canStart = computed(() => phase.matching.total > 0 && playing.value.some(({ connected }) => connected))
</script>

<template>
  <div class="lobby">
    <main class="columns">
      <h1 class="visually-hidden">Lobby of game {{ view.code }}</h1>
      <InviteBox class="invite" :code="view.code" />
      <PlayerRoster v-if="!isHost" class="players" :view :is-host @send="$emit('send', $event)" />
      <div class="settings">
        <SettingsForm v-if="isHost" :settings="draft" @change="change" />
        <SettingsSummary v-else :settings="view.settings" />
      </div>
      <!-- Below the settings on the host's phone: a full room would push them out of reach. -->
      <PlayerRoster v-if="isHost" class="players" :view :is-host @send="$emit('send', $event)" />
      <ThemePicker class="look" />
    </main>

    <footer class="start">
      <div class="pool">
        <p>{{ plural(playing.length, 'player') }}</p>
        <p v-if="warning" class="warning" role="status">{{ warning }}</p>
        <p v-else class="soft">{{ plural(phase.matching.unseen, 'new question') }} to pick from</p>
      </div>
      <button
        v-if="isHost"
        type="button"
        class="button primary"
        :disabled="!canStart"
        @click="$emit('send', { type: 'start' })"
      >
        {{ playing.length ? 'Start the game' : 'Waiting for players' }}
      </button>
      <p v-else class="soft">The host starts the game.</p>
    </footer>
  </div>
</template>

<style scoped>
.lobby {
  display: grid;
  grid-template-rows: 1fr auto;
  min-height: 100dvh;
}

.columns {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-content: start;
  gap: 1.5rem clamp(2rem, 6vw, 5rem);
  width: 100%;
  max-width: 76rem;
  margin-inline: auto;
  padding: max(1rem, env(safe-area-inset-top)) clamp(1rem, 4vw, 3rem) 2rem;
}

.start {
  position: sticky;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.75rem max(1rem, calc((100vw - 76rem) / 2 + 3rem)) max(0.75rem, env(safe-area-inset-bottom));
  border-top: 1px solid var(--ink-soft);
  background: var(--surface);
}

.start .button {
  flex: none;
  min-height: 3.25rem;
  font-size: 1.125rem;
}

.pool {
  line-height: 1.3;
}

.warning {
  color: var(--bad);
  font-size: 0.9375rem;
}

@media (min-width: 60rem) {
  .columns {
    grid-template: 'invite settings' auto 'players settings' auto 'players look' 1fr / minmax(0, 5fr) minmax(0, 7fr);
    padding-top: 2.5rem;
  }

  .invite {
    grid-area: invite;
  }

  .players {
    grid-area: players;
  }

  .settings {
    grid-area: settings;
  }

  .look {
    grid-area: look;
  }
}
</style>
