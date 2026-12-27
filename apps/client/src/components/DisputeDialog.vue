<script setup lang="ts">
import { DISPUTE_MAX, DISPUTE_MIN } from '@mapguessr/shared'
import { onMounted, ref, useId, useTemplateRef } from 'vue'
import { sendDispute } from '@/lib/api.ts'

const { questionId } = defineProps<{ questionId: string }>()
defineEmits<{ close: [] }>()

type Progress = { kind: 'writing'; problem: string | null } | { kind: 'sending' } | { kind: 'sent' }

const dialog = useTemplateRef('dialog')
const id = useId()
const message = ref('')
const progress = ref<Progress>({ kind: 'writing', problem: null })

onMounted(() => dialog.value?.showModal())

async function submit() {
  progress.value = { kind: 'sending' }
  const problem = await sendDispute(questionId, message.value)
  progress.value = problem === null ? { kind: 'sent' } : { kind: 'writing', problem }
}
</script>

<template>
  <dialog ref="dialog" :aria-labelledby="`${id}-title`" @close="$emit('close')">
    <div v-if="progress.kind === 'sent'" class="content">
      <h2 :id="`${id}-title`">Thank you</h2>
      <p role="status">Your report is saved. Someone will check the question.</p>
      <button type="button" class="button primary" autofocus @click="dialog?.close()">Close</button>
    </div>
    <form v-else class="content" @submit.prevent="submit">
      <h2 :id="`${id}-title`">What is wrong with this question?</h2>
      <label :for="`${id}-message`">For example the wrong place, or wording that points somewhere else.</label>
      <textarea
        :id="`${id}-message`"
        v-model="message"
        class="field"
        rows="4"
        :minlength="DISPUTE_MIN"
        :maxlength="DISPUTE_MAX"
        required
        autofocus
      ></textarea>
      <p v-if="progress.kind === 'writing' && progress.problem" class="problem" role="alert">{{ progress.problem }}</p>
      <div class="actions">
        <button class="button primary" :disabled="progress.kind === 'sending'">Send report</button>
        <button type="button" class="button" @click="dialog?.close()">Cancel</button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
dialog {
  width: min(30rem, calc(100vw - 2rem));
  padding: 1.25rem;
  border: 1px solid var(--ink-soft);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--ink);
  box-shadow: var(--shadow);
}

dialog::backdrop {
  background: color-mix(in oklab, var(--bg) 70%, transparent);
}

.content {
  display: grid;
  justify-items: start;
  gap: 0.75rem;
}

h2 {
  font-size: 1.375rem;
}

.problem {
  color: var(--bad);
}

.actions {
  display: flex;
  gap: 0.75rem;
}
</style>
