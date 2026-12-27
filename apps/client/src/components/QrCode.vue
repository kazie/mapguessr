<script setup lang="ts">
import QRCode from 'qrcode'
import { computed } from 'vue'

const { text } = defineProps<{ text: string }>()

const code = computed(() => {
  const { size, data } = QRCode.create(text, { errorCorrectionLevel: 'M' }).modules
  const dark = Array.from(data.keys()).filter((i) => data[i])
  return { size, path: dark.map((i) => `M${i % size} ${Math.floor(i / size)}h1v1h-1z`).join('') }
})
</script>

<template>
  <svg class="qr" :viewBox="`-4 -4 ${code.size + 8} ${code.size + 8}`" role="img" :aria-label="`QR code for ${text}`">
    <path :d="code.path" />
  </svg>
</template>

<style scoped>
/* Black on white in every theme: many phones can't read a light code on a dark ground. */
.qr {
  display: block;
  aspect-ratio: 1;
  background: white;
  fill: black;
  shape-rendering: crispEdges;
}
</style>
