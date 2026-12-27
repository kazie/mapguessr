<script setup lang="ts">
import { provideNow } from '@/connection/serverClock.ts'
import { useRoomConnection } from '@/connection/useRoomConnection.ts'
import { preloadMaps } from '@/lib/maps.ts'
import TvScreen from '@/tv/TvScreen.vue'

const { code } = defineProps<{ code: string }>()
const { view, status, error, now, reopen } = useRoomConnection(code, { type: 'hello', as: 'screen' })
provideNow(now)
preloadMaps()
</script>

<template>
  <TvScreen :code :view :status :error @reopen="reopen" />
</template>
