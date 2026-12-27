<script setup lang="ts">
import { computed, shallowRef } from 'vue'
import { roomUrl } from '@/lib/urls.ts'
import QrCode from './QrCode.vue'

const { code } = defineProps<{ code: string }>()

const { host } = location
const url = computed(() => roomUrl(code))
// Browsers only offer the clipboard over https. The link itself can still be copied by hand.
const canCopy = 'clipboard' in navigator
const copied = shallowRef(false)

async function copy() {
  try {
    await navigator.clipboard.writeText(url.value)
    copied.value = true
  } catch {
    // The browser refused. The button keeps its text, and the link is still there to copy by hand.
  }
}
</script>

<template>
  <section class="invite" aria-label="Invite players">
    <div class="how">
      <p class="soft">Join with code</p>
      <p class="code">{{ code }}</p>
      <a class="link" :href="url">{{ host }}<wbr />/room/{{ code }}</a>
      <button v-if="canCopy" type="button" class="text-button" @click="copy">
        <span aria-live="polite">{{ copied ? 'Link copied' : 'Copy the link' }}</span>
      </button>
    </div>
    <QrCode class="qr" :text="url" />
    <p class="screen">
      <a :href="`/screen/${code}`" target="_blank">Open the TV screen</a>
      <span class="soft"> on a big screen everyone can see. Phones work without it too.</span>
    </p>
  </section>
</template>

<style scoped>
.invite {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.5rem 1rem;
}

.code {
  font-family: var(--font-display);
  font-size: clamp(3rem, 14vw, 5rem);
  font-weight: 700;
  line-height: 1.05;
  letter-spacing: 0.06em;
}

.link {
  display: block;
  overflow-wrap: anywhere;
}

.qr {
  align-self: center;
  width: clamp(7.5rem, 34vw, 11rem);
}

.screen {
  grid-column: 1 / -1;
}
</style>
