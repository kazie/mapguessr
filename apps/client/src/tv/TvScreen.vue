<script setup lang="ts">
import type { RoomView } from '@mapguessr/shared'
import { onBeforeUnmount, onMounted } from 'vue'
import ClosedNotice from '@/components/ClosedNotice.vue'
import ConnectingNotice from '@/components/ConnectingNotice.vue'
import ConnectionBanner from '@/components/ConnectionBanner.vue'
import type { ConnectionStatus } from '@/connection/useRoomConnection.ts'
import { useWakeLock } from '@/lib/useWakeLock.ts'
import ReadPhase from '@/phases/ReadPhase.vue'
import TvFinal from './TvFinal.vue'
import TvGuess from './TvGuess.vue'
import TvLobby from './TvLobby.vue'
import TvReveal from './TvReveal.vue'

/** Everything `/screen/:code` can show. Nobody can reach it from the sofa, so it has no controls. */
defineProps<{ code: string; view: RoomView | null; status: ConnectionStatus; error: string | null }>()
defineEmits<{ reopen: [] }>()

useWakeLock()
onMounted(() => document.documentElement.classList.add('tv'))
onBeforeUnmount(() => document.documentElement.classList.remove('tv'))
</script>

<template>
  <ClosedNotice v-if="status.kind === 'closed'" :code :reason="status.reason" @reopen="$emit('reopen')" />
  <ConnectingNotice v-else-if="!view" />
  <div v-else>
    <TvLobby v-if="view.phase.kind === 'lobby'" :view />
    <ReadPhase
      v-else-if="view.phase.kind === 'read'"
      :key="view.phase.question.id"
      :phase="view.phase"
      :is-host="false"
    />
    <TvGuess v-else-if="view.phase.kind === 'guess'" :key="view.phase.question.id" :view :phase="view.phase" />
    <TvReveal v-else-if="view.phase.kind === 'reveal'" :key="view.phase.question.id" :view :phase="view.phase" />
    <TvFinal v-else :ranking="view.phase.ranking" />
    <ConnectionBanner :reconnecting="status.kind === 'reconnecting'" :paused="view.paused" :error />
  </div>
</template>
