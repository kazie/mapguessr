<script setup lang="ts">
import { computed, ref } from 'vue'
import ThemePicker from '@/components/ThemePicker.vue'
import { useTheme } from '@/themes/index.ts'
import { SCENES } from './scenes.ts'

const DEVICES = {
  Phone: { width: 360, height: 740 },
  Laptop: { width: 1280, height: 800 },
  TV: { width: 1920, height: 1080 },
}

const scene = ref('lobby-host')
const device = ref<keyof typeof DEVICES>('Phone')
const running = ref(false)
const { theme } = useTheme()

const size = computed(() => DEVICES[device.value])
const src = computed(() => `/dev/${scene.value}${running.value ? '?run' : ''}`)
/** Remounting the frame restarts the scene and picks up the theme. */
const frameKey = computed(() => [src.value, theme.value, device.value].join(' '))
</script>

<template>
  <div class="gallery">
    <nav>
      <section v-for="(scenes, group) in SCENES" :key="group">
        <h2>{{ group }}</h2>
        <label v-for="(_, name) in scenes" :key="name"
          ><input v-model="scene" type="radio" :value="name" /> {{ name }}</label
        >
      </section>
    </nav>
    <main>
      <div class="controls">
        <label v-for="(_, name) in DEVICES" :key="name"
          ><input v-model="device" type="radio" :value="name" /> {{ name }}</label
        >
        <label><input v-model="running" type="checkbox" /> Run the clock</label>
        <a :href="src" target="_blank">Open alone</a>
        <ThemePicker />
      </div>
      <iframe :key="frameKey" :src :title="scene" :width="size.width" :height="size.height"></iframe>
    </main>
  </div>
</template>

<style scoped>
.gallery {
  display: grid;
  grid-template-columns: 14rem minmax(0, 1fr);
  height: 100dvh;
}

nav {
  overflow-y: auto;
  padding: 1rem;
  border-right: 1px solid var(--line);
}

nav label {
  display: block;
}

h2 {
  margin-block: 0.75rem 0.25rem;
  font-size: 1rem;
}

main {
  overflow: auto;
  padding: 1rem;
}

.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0 1.25rem;
}

iframe {
  border: 1px solid var(--ink-soft);
}
</style>
