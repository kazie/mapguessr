<script setup lang="ts">
import { clamp } from '@mapguessr/shared'
import { computed } from 'vue'
import { useNow } from '@/connection/serverClock.ts'
import { formatNumber } from '@/lib/format.ts'

const { value, from, until } = defineProps<{ value: number; from: number; until: number }>()

const now = useNow()
const shown = computed(() => {
  const share = clamp((now.value - from) / (until - from), 0, 1)
  return Math.round(value * (1 - (1 - share) ** 3))
})
</script>

<template>
  <span class="numeric">{{ formatNumber(shown) }}</span>
</template>
