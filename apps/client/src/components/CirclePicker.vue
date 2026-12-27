<script setup lang="ts">
import { CIRCLE_RULES, CIRCLES, type Circle } from '@mapguessr/shared'
import { useId } from 'vue'
import { formatNumber } from '@/lib/format.ts'

defineProps<{ disabled: boolean }>()
const model = defineModel<Circle | null>({ required: true })

const LABELS: Record<Circle, string> = { small: 'Small', medium: 'Medium', large: 'Large' }
const OPTIONS = [
  { value: null, label: 'None', bonus: '+0' },
  ...[...CIRCLES].reverse().map((circle) => ({
    value: circle,
    label: LABELS[circle],
    bonus: `+${formatNumber(CIRCLE_RULES[circle].bonus)}`,
  })),
]
const name = useId()
</script>

<template>
  <fieldset class="circles" :disabled>
    <legend>Circle around your pin. Bonus if it holds the answer.</legend>
    <div class="options">
      <label v-for="{ value, label, bonus } in OPTIONS" :key="label">
        <input v-model="model" type="radio" class="visually-hidden" :name :value />
        <span class="option">
          {{ label }}
          <small class="numeric">{{ bonus }}</small>
        </span>
      </label>
    </div>
  </fieldset>
</template>

<style scoped>
legend {
  padding: 0 0 0.25rem;
  color: var(--ink-soft);
  font-size: 0.875rem;
}

.options {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
}

label {
  position: relative;
  cursor: pointer;
}

.option {
  display: grid;
  align-content: center;
  justify-items: center;
  min-height: 2.75rem;
  margin-inline-start: -1px;
  border: 1px solid var(--ink-soft);
  background: var(--surface);
  font-size: 0.9375rem;
  line-height: 1.2;
}

small {
  font-size: 0.8125rem;
}

input:checked + .option {
  background: var(--ink);
  color: var(--bg);
}

input:focus-visible + .option {
  position: relative;
  outline: 3px solid var(--accent);
  outline-offset: 2px;
}

input:disabled + .option {
  border-color: var(--line);
  background: var(--surface);
  color: var(--ink-soft);
  cursor: not-allowed;
}
</style>
