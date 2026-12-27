<script setup lang="ts">
import { NAME_MAX } from '@mapguessr/shared'
import { computed, ref, useId } from 'vue'
import { rememberName } from '@/lib/playerName.ts'
import { vFocus } from '@/lib/vFocus.ts'

const { name, action } = defineProps<{ name: string; action: string }>()
const emit = defineEmits<{ submit: [name: string] }>()

const id = useId()
const typed = ref(name)
const trimmed = computed(() => typed.value.trim())

function submit() {
  rememberName(trimmed.value)
  emit('submit', trimmed.value)
}
</script>

<template>
  <form class="name-form" @submit.prevent="submit">
    <label :for="id">Your name</label>
    <div class="line">
      <input
        :id
        v-model="typed"
        v-focus
        class="field"
        :maxlength="NAME_MAX"
        autocomplete="nickname"
        autocapitalize="words"
        spellcheck="false"
        enterkeyhint="go"
      />
      <button class="button primary" :disabled="!trimmed">{{ action }}</button>
    </div>
  </form>
</template>

<style scoped>
.name-form {
  width: 100%;
  max-width: 26rem;
}

label {
  display: block;
  margin-bottom: 0.25rem;
  font-weight: 700;
}

.line {
  display: flex;
  gap: 0.5rem;
}

.button {
  flex: none;
}
</style>
