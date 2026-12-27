<script setup lang="ts">
import type { RoomView } from '@mapguessr/shared'
import { computed } from 'vue'
import PlayerName from '@/components/PlayerName.vue'
import QrCode from '@/components/QrCode.vue'
import { plural } from '@/lib/format.ts'
import { chosenOption, MAIN_CHOICES } from '@/lib/settingChoices.ts'
import { roomUrl } from '@/lib/urls.ts'

const { view } = defineProps<{ view: RoomView }>()

const { host } = location
const url = computed(() => roomUrl(view.code))
const playing = computed(() => view.players.filter(({ plays }) => plays))
const choices = computed(() =>
  MAIN_CHOICES.map((choice) => ({
    id: choice.id,
    label: choice.label,
    chosen: chosenOption(choice, view.settings)?.label,
  })),
)
</script>

<template>
  <main class="tv-lobby">
    <section class="join" aria-label="How to join">
      <QrCode class="qr" :text="url" />
      <div>
        <h1 class="code">{{ view.code }}</h1>
        <p class="url">Scan the code, or go to {{ host }}<wbr />/room/{{ view.code }}</p>
      </div>
    </section>
    <section class="people" aria-label="Players">
      <h2>{{ playing.length ? plural(playing.length, 'player') : 'Nobody here yet' }}</h2>
      <ul :class="{ many: playing.length > 10 }">
        <li v-for="player in playing" :key="player.id"><PlayerName :player /></li>
      </ul>
    </section>
    <dl class="choices">
      <div v-for="{ id, label, chosen } in choices" :key="id">
        <dt class="soft">{{ label }}</dt>
        <dd>{{ chosen }}</dd>
      </div>
    </dl>
  </main>
</template>

<style scoped>
.tv-lobby {
  display: grid;
  grid-template: minmax(0, 1fr) auto / minmax(0, 1.1fr) minmax(0, 1fr);
  gap: 2.5rem 4rem;
  height: 100dvh;
  padding: 3rem 4rem 2rem;
}

.join {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 1.5rem;
}

.qr {
  flex: none;
  align-self: start;
  width: 36vh;
}

.code {
  font-size: 8.5rem;
  line-height: 0.95;
  letter-spacing: 0.06em;
}

.url {
  margin-top: 0.5rem;
  font-size: 1.5rem;
  overflow-wrap: anywhere;
}

.people {
  align-self: center;
  max-height: 100%;
  overflow: hidden;
}

h2 {
  margin-bottom: 1rem;
  font-size: 2.25rem;
}

ul {
  display: grid;
  gap: 0.625rem 2rem;
  font-size: 1.75rem;
}

.many {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  row-gap: 0.375rem;
  font-size: 1.25rem;
}

li {
  min-width: 0;
}

.choices {
  grid-column: 1 / -1;
  display: flex;
  justify-content: space-between;
  gap: 1rem 2rem;
  padding-top: 1.25rem;
  border-top: 1px solid var(--ink-soft);
  font-size: 1.25rem;
}

dd {
  font-weight: 700;
}
</style>
