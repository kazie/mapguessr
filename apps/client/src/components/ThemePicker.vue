<script setup lang="ts">
import { THEMES, useTheme, type Theme } from '@/themes/index.ts'

const LABELS: Record<Theme, string> = { atlas: 'Expedition atlas', mission: 'Mission control', clean: 'Clean' }
const { theme, setTheme } = useTheme()
</script>

<template>
  <fieldset class="themes">
    <legend class="soft">Look on this device</legend>
    <label v-for="option in THEMES" :key="option">
      <input type="radio" name="theme" :value="option" :checked="option === theme" @change="setTheme(option)" />
      {{ LABELS[option] }}
    </label>
  </fieldset>
</template>

<style scoped>
.themes {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 1.25rem;
}

legend {
  float: left;
}

label {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 2.75rem;
  cursor: pointer;
}

input {
  width: 1.125rem;
  height: 1.125rem;
  margin: 0;
  accent-color: var(--accent);
}
</style>
