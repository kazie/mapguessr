<script setup lang="ts">
import { playerKey } from '@/connection/playerKey.ts'
import { provideNow } from '@/connection/serverClock.ts'
import { useRoomConnection } from '@/connection/useRoomConnection.ts'
import { preloadMaps } from '@/lib/maps.ts'
import RoomScreen from './RoomScreen.vue'

const { code } = defineProps<{ code: string }>()
const { view, status, error, now, send, reopen } = useRoomConnection(code, {
  type: 'hello',
  as: 'play',
  key: playerKey(),
})
provideNow(now)
preloadMaps()
</script>

<template>
  <RoomScreen :code :view :status :error @send="send" @reopen="reopen" />
</template>
