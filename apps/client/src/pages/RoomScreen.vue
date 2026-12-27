<script setup lang="ts">
import type { ClientMessage, RoomView } from '@mapguessr/shared'
import { RouterLink } from 'vue-router'
import ConnectionBanner from '@/components/ConnectionBanner.vue'
import ClosedNotice from '@/components/ClosedNotice.vue'
import ConnectingNotice from '@/components/ConnectingNotice.vue'
import JoinForm from '@/components/JoinForm.vue'
import type { ConnectionStatus } from '@/connection/useRoomConnection.ts'
import PlayScreen from '@/phases/PlayScreen.vue'

/** Everything `/room/:code` can show, for any state of the connection. */
defineProps<{ code: string; view: RoomView | null; status: ConnectionStatus; error: string | null }>()
defineEmits<{ send: [message: ClientMessage]; reopen: [] }>()
</script>

<template>
  <ClosedNotice v-if="status.kind === 'closed'" :code :reason="status.reason" @reopen="$emit('reopen')">
    <RouterLink v-if="status.reason === 'full'" class="button" :to="`/screen/${code}`">Watch instead</RouterLink>
  </ClosedNotice>
  <ConnectingNotice v-else-if="!view" />
  <template v-else>
    <JoinForm v-if="view.youId === null" :view @send="$emit('send', $event)" />
    <PlayScreen v-else :view :online="status.kind === 'open'" @send="$emit('send', $event)" />
    <ConnectionBanner :reconnecting="status.kind === 'reconnecting'" :error />
  </template>
</template>
