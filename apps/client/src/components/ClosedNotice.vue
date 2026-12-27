<script setup lang="ts">
import { RouterLink } from 'vue-router'
import type { ByeReason } from '@/connection/useRoomConnection.ts'
import NoticePage from './NoticePage.vue'

const { code } = defineProps<{ code: string; reason: ByeReason }>()
defineEmits<{ reopen: [] }>()

const NOTICES: Record<ByeReason, { title: string; text: string }> = {
  'no-room': {
    title: `There is no game ${code}`,
    text: 'Check the code with the host. Games close when nobody has been in them for a while.',
  },
  kicked: {
    title: 'You were removed from this game',
    text: 'The host removed you. You can still join or host another game.',
  },
  full: { title: `Game ${code} is full`, text: 'No more players fit in this game.' },
  replaced: {
    title: 'You are playing in another tab',
    text: 'This game is open in a newer tab or window of this browser.',
  },
}
</script>

<template>
  <NoticePage :title="NOTICES[reason].title">
    <p>{{ NOTICES[reason].text }}</p>
    <div class="actions">
      <button v-if="reason === 'replaced'" type="button" class="button primary" @click="$emit('reopen')">
        Play here instead
      </button>
      <slot />
      <RouterLink class="button" to="/">Go to the start page</RouterLink>
    </div>
  </NoticePage>
</template>

<style scoped>
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}
</style>
