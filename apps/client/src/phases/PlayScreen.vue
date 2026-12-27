<script setup lang="ts">
import type { ClientMessage, RoomView } from '@mapguessr/shared'
import { computed, nextTick, shallowRef, watch } from 'vue'
import DisputeDialog from '@/components/DisputeDialog.vue'
import { announcement } from '@/lib/announcement.ts'
import { useWakeLock } from '@/lib/useWakeLock.ts'
import FinalPhase from './FinalPhase.vue'
import GuessPhase from './GuessPhase.vue'
import HostGuessPhase from './HostGuessPhase.vue'
import LobbyPhase from './LobbyPhase.vue'
import ReadPhase from './ReadPhase.vue'
import RevealPhase from './RevealPhase.vue'

const { view } = defineProps<{ view: RoomView; online: boolean }>()
defineEmits<{ send: [message: ClientMessage] }>()

useWakeLock()

const isHost = computed(() => view.youId !== null && view.youId === view.hostId)
const isPlaying = computed(() => view.players.some(({ id, plays }) => id === view.youId && plays))
/** Changes with the phase and the question, so that nothing of the last round or game lives on in the next. */
const screenKey = computed(() =>
  'question' in view.phase ? `${view.phase.kind} ${view.phase.question.id}` : view.phase.kind,
)

// The focused button is gone when the screen changes. Without this, keyboard users would start over from the top.
const screen = shallowRef<HTMLElement>()
watch(screenKey, async () => {
  await nextTick()
  if (!document.activeElement || document.activeElement === document.body) screen.value?.focus()
})

/** Kept here so that a half-written report survives the start of the next question. */
const disputedId = shallowRef<string | null>(null)
</script>

<template>
  <div>
    <p class="visually-hidden" role="status">{{ announcement(view.phase) }}</p>
    <div ref="screen" :key="screenKey" class="screen" tabindex="-1">
      <LobbyPhase v-if="view.phase.kind === 'lobby'" :view :phase="view.phase" :is-host @send="$emit('send', $event)" />
      <ReadPhase v-else-if="view.phase.kind === 'read'" :phase="view.phase" :is-host @send="$emit('send', $event)" />
      <HostGuessPhase
        v-else-if="view.phase.kind === 'guess' && !isPlaying"
        :view
        :phase="view.phase"
        @send="$emit('send', $event)"
      />
      <GuessPhase
        v-else-if="view.phase.kind === 'guess'"
        :view
        :phase="view.phase"
        :online
        @send="$emit('send', $event)"
      />
      <RevealPhase
        v-else-if="view.phase.kind === 'reveal'"
        :view
        :phase="view.phase"
        :is-host
        @send="$emit('send', $event)"
        @dispute="disputedId = $event"
      />
      <FinalPhase v-else :view :phase="view.phase" :is-host @send="$emit('send', $event)" />
    </div>
    <DisputeDialog v-if="disputedId !== null" :question-id="disputedId" @close="disputedId = null" />
  </div>
</template>

<style scoped>
.screen:focus {
  outline: none;
}
</style>
