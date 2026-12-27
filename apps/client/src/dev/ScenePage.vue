<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import RecapView from '@/components/RecapView.vue'
import { provideNow, useServerClock } from '@/connection/serverClock.ts'
import RoomScreen from '@/pages/RoomScreen.vue'
import TvScreen from '@/tv/TvScreen.vue'
import { findScene } from './scenes.ts'

/** Shows one scene, frozen at its moment. With `?run` the clock goes on from there. */
const { scene: name } = defineProps<{ scene: string }>()
const scene = computed(() => findScene(name))

provideNow(useServerClock('run' in useRoute().query).now)

const OPEN = { kind: 'open' } as const
</script>

<template>
  <p v-if="!scene">There is no scene called {{ name }}.</p>
  <RecapView v-else-if="scene.kind === 'recap'" :recap="scene.recap" />
  <TvScreen
    v-else-if="scene.kind === 'screen'"
    code="GLBE"
    :view="scene.view"
    :status="scene.status ?? OPEN"
    :error="null"
  />
  <RoomScreen v-else code="GLBE" :view="scene.view" :status="scene.status ?? OPEN" :error="scene.error ?? null" />
</template>
