<script setup lang="ts">
import { onMounted, shallowRef } from 'vue'
import { RouterLink } from 'vue-router'
import NoticePage from '@/components/NoticePage.vue'
import RecapView from '@/components/RecapView.vue'
import { fetchRecap, type RecapResult } from '@/lib/api.ts'

const { id } = defineProps<{ id: string }>()
const result = shallowRef<RecapResult | { kind: 'loading' }>({ kind: 'loading' })

async function load() {
  result.value = { kind: 'loading' }
  result.value = await fetchRecap(id)
}
onMounted(load)
</script>

<template>
  <RecapView v-if="result.kind === 'found'" :recap="result.recap" />
  <NoticePage v-else-if="result.kind === 'missing'" title="This game is not here">
    <p>The link may be incomplete, or the game was never finished.</p>
    <RouterLink class="button" to="/">Go to the start page</RouterLink>
  </NoticePage>
  <NoticePage v-else-if="result.kind === 'failed'" title="The game did not load">
    <p>{{ result.problem }}</p>
    <button type="button" class="button primary" @click="load">Try again</button>
  </NoticePage>
  <p v-else class="visually-hidden" role="status">Loading the game</p>
</template>
