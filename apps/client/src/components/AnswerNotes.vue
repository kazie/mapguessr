<script setup lang="ts">
import type { RevealedQuestion } from '@mapguessr/shared'

defineProps<{ question: RevealedQuestion }>()
defineEmits<{ dispute: [] }>()
</script>

<template>
  <section class="notes" aria-label="About the answer">
    <p>{{ question.explanation }}</p>
    <ul class="sources">
      <li v-for="source in question.sources" :key="source.url">
        <a :href="source.url" target="_blank" rel="noopener noreferrer">{{ source.title }}</a>
        <span class="soft">
          {{ source.publisher
          }}<template v-if="source.archiveUrl"
            >, <a :href="source.archiveUrl" target="_blank" rel="noopener noreferrer">saved copy</a></template
          >
        </span>
      </li>
    </ul>
    <button type="button" class="text-button" @click="$emit('dispute')">Something wrong with this question?</button>
  </section>
</template>

<style scoped>
.notes {
  overflow-wrap: anywhere;
}

.sources {
  margin-top: 0.5rem;
  font-size: 0.9375rem;
}

.sources li {
  padding-block: 0.375rem;
}

.sources span {
  display: block;
}
</style>
