<script setup lang="ts">
import { RouterLink } from 'vue-router'
import NoticePage from '@/components/NoticePage.vue'
</script>

<template>
  <NoticePage title="There is nothing at this address">
    <RouterLink class="button" to="/">Go to the start page</RouterLink>
  </NoticePage>
</template>
