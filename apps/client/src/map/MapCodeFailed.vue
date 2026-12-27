<script setup lang="ts">
import { shallowRef } from 'vue'
import { isReachable } from '@/lib/api.ts'
import MapFailed from './MapFailed.vue'

const isChecking = shallowRef(false)

/**
 * A new page is the only sure way to the code: some browsers remember that an import failed, and after an update the
 * server no longer has the files that this page knows. Without a connection it would be the browser's own error page.
 */
async function reload(): Promise<void> {
  isChecking.value = true
  if (await isReachable()) location.reload()
  else isChecking.value = false
}
</script>

<template>
  <MapFailed :busy="isChecking" @retry="reload" />
</template>
