<script setup lang="ts">
import type { Settings } from '@mapguessr/shared'
import { computed, useId } from 'vue'
import { chosenOption, type SettingChoice } from '@/lib/settingChoices.ts'

const { choice, settings } = defineProps<{ choice: SettingChoice; settings: Settings }>()
defineEmits<{ change: [change: Partial<Settings>] }>()

const id = useId()
const chosen = computed(() => chosenOption(choice, settings))
</script>

<template>
  <fieldset class="choice" :aria-describedby="`${id}-explain`">
    <legend>{{ choice.label }}</legend>
    <div class="options">
      <label v-for="option in choice.options" :key="option.id">
        <input
          type="radio"
          class="visually-hidden"
          :name="id"
          :value="option.id"
          :checked="option === chosen"
          @change="$emit('change', option.change)"
        />
        <span class="option">{{ option.label }}</span>
      </label>
    </div>
    <p :id="`${id}-explain`" class="explain soft" aria-live="polite">{{ chosen?.explain }}</p>
  </fieldset>
</template>

<style scoped>
.choice {
  padding-block: 0.875rem;
  border-top: 1px solid var(--line);
}

legend {
  float: left;
  width: 100%;
  margin-bottom: 0.375rem;
  font-weight: 700;
}

.options {
  clear: both;
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}

label {
  position: relative;
  cursor: pointer;
}

.option {
  display: grid;
  place-items: center;
  min-width: 2.75rem;
  min-height: 2.75rem;
  padding: 0.25rem 0.5rem;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
}

label:hover .option {
  border-color: var(--ink-soft);
}

input:checked + .option {
  border-color: var(--ink);
  background: var(--ink);
  color: var(--bg);
  font-weight: 700;
}

input:focus-visible + .option {
  outline: 3px solid var(--accent);
  outline-offset: 2px;
}

.explain {
  margin-top: 0.375rem;
}

@media (min-width: 34rem) {
  .option {
    padding-inline: 0.875rem;
  }

  .choice {
    display: grid;
    grid-template-columns: 9rem 1fr;
    column-gap: 1rem;
  }

  legend {
    float: none;
    display: contents;
  }

  .options,
  .explain {
    grid-column: 2;
  }
}
</style>
