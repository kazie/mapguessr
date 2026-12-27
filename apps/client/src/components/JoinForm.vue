<script setup lang="ts">
import type { ClientMessage, RoomView } from '@mapguessr/shared'
import { computed } from 'vue'
import { joinNames } from '@/lib/format.ts'
import { rememberedName } from '@/lib/playerName.ts'
import NameForm from './NameForm.vue'
import NoticePage from './NoticePage.vue'

const { view } = defineProps<{ view: RoomView }>()
defineEmits<{ send: [message: ClientMessage] }>()

const NAMES_AT_MOST = 4

const alreadyHere = computed(() => {
  const names = view.players.map(({ name }) => name)
  if (names.length === 0) return 'You are the first one here.'
  const more = names.length - NAMES_AT_MOST
  const listed = more > 0 ? [...names.slice(0, NAMES_AT_MOST), `${more} more`] : names
  return `${joinNames(listed)} ${names.length === 1 ? 'is' : 'are'} here.`
})
</script>

<template>
  <NoticePage :title="`Join game ${view.code}`">
    <NameForm :name="rememberedName()" action="Join" @submit="$emit('send', { type: 'join', name: $event })" />
    <p class="soft here">{{ alreadyHere }}</p>
    <p v-if="view.phase.kind !== 'lobby'" class="soft">The game has started. You play from the next question.</p>
  </NoticePage>
</template>

<style scoped>
.here {
  overflow-wrap: anywhere;
}
</style>
