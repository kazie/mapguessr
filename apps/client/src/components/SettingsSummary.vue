<script setup lang="ts">
import type { Settings } from '@mapguessr/shared'
import { computed } from 'vue'
import { chosenOption, extraChoices, MAIN_CHOICES } from '@/lib/settingChoices.ts'

/** The host's choices, for everyone else. */
const { settings } = defineProps<{ settings: Settings }>()

const rows = computed(() =>
  [...MAIN_CHOICES, ...extraChoices(settings)].map((choice) => ({
    id: choice.id,
    label: choice.label,
    chosen: chosenOption(choice, settings),
  })),
)
</script>

<template>
  <section aria-label="Game settings">
    <h2>The host's choices</h2>
    <dl>
      <div v-for="{ id, label, chosen } in rows" :key="id">
        <dt>{{ label }}</dt>
        <dd>
          <strong>{{ chosen?.label }}</strong>
          <span class="soft">{{ chosen?.explain }}</span>
        </dd>
      </div>
    </dl>
  </section>
</template>

<style scoped>
h2 {
  margin-bottom: 0.375rem;
  font-size: 1.375rem;
}

dl > div {
  display: grid;
  grid-template-columns: minmax(6.5rem, 9rem) 1fr;
  gap: 1rem;
  padding-block: 0.625rem;
  border-top: 1px solid var(--line);
}

dd > span {
  display: block;
}
</style>
