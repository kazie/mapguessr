<script setup lang="ts">
import type { Settings } from '@mapguessr/shared'
import { computed } from 'vue'
import { chosenOption, extraChoices, MAIN_CHOICES } from '@/lib/settingChoices.ts'
import ChoiceField from './ChoiceField.vue'

const { settings } = defineProps<{ settings: Settings }>()
defineEmits<{ change: [change: Partial<Settings>] }>()

const extras = computed(() => extraChoices(settings))
const extrasSummary = computed(() =>
  extras.value.map((extra) => `${extra.label}: ${chosenOption(extra, settings)?.label.toLowerCase()}`).join(', '),
)
</script>

<template>
  <section aria-label="Game settings">
    <h2>Your game</h2>
    <ChoiceField v-for="choice in MAIN_CHOICES" :key="choice.id" :choice :settings @change="$emit('change', $event)" />
    <details>
      <summary>
        <span class="title">Extras and timing</span>
        <span class="soft now">{{ extrasSummary }}</span>
      </summary>
      <ChoiceField v-for="choice in extras" :key="choice.id" :choice :settings @change="$emit('change', $event)" />
    </details>
  </section>
</template>

<style scoped>
h2 {
  margin-bottom: 0.375rem;
  font-size: 1.375rem;
}

details {
  border-block: 1px solid var(--line);
}

summary {
  padding-block: 0.875rem;
  cursor: pointer;
}

.title {
  font-weight: 700;
}

.now {
  display: block;
}

[open] .now {
  display: none;
}
</style>
