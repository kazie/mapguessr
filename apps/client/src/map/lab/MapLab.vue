<script setup lang="ts">
import {
  circleRadiusKm,
  CIRCLES,
  decayKm,
  FRAME_LEVELS,
  FrameSchema,
  revealTimeline,
  type Circle,
  type LatLon,
} from '@mapguessr/shared'
import { computed, reactive, ref, watch } from 'vue'
import catalogue from '../../../../../content/frames.json'
import { useServerClock } from '@/connection/serverClock.ts'
import { THEMES, useTheme, type Theme } from '@/themes/index.ts'
import { formatDistance } from '../formatDistance.ts'
import GuessMap from '../GuessMap.vue'
import RevealMap from '../RevealMap.vue'
import { fakePins, isSpread, placeIn, type Spread } from './scenes.ts'

const frames = catalogue.map((frame) => FrameSchema.parse(frame))
const PIN_COUNTS = [0, 1, 3, 6, 12, 30]
const SPREADS: Record<Spread, string> = { wide: 'All over', near: 'Close race', same: 'Same spot' }
const ABOUT: Record<Theme, { name: string; words: string }> = {
  atlas: { name: 'Expedition atlas', words: 'Paper, ink and engraved coasts' },
  mission: { name: 'Mission control', words: 'Glowing coastlines in the dark' },
  clean: { name: 'Clean', words: 'Bright, calm and modern' },
}

/** The address remembers the scene, so that it can be shared and photographed. */
const query = new URLSearchParams(location.search)
const spread = query.get('spread')
const scene = reactive({
  frameId: query.get('frame') ?? 'world',
  globe: query.get('globe') !== 'off',
  view: query.get('view') === 'reveal' ? ('reveal' as const) : ('guess' as const),
  pins: Number(query.get('pins') ?? 6),
  spread: isSpread(spread) ? spread : 'wide',
  circle: null as Circle | null,
  locked: false,
})
watch(scene, ({ frameId, globe, view, pins, spread }) => {
  const next = new URLSearchParams({ frame: frameId, globe: globe ? 'on' : 'off', view, pins: String(pins), spread })
  history.replaceState(null, '', `?${next}`)
})

const { theme, setTheme } = useTheme()
const frame = computed(() => frames.find(({ id }) => id === scene.frameId) ?? FrameSchema.parse(catalogue[0]))
const place = computed(() => placeIn(frame.value))
const pins = computed(() => fakePins(frame.value, place.value, scene.pins, scene.spread))
const pin = ref<LatLon | null>(null)
const circleKm = computed(() => scene.circle && circleRadiusKm(scene.circle, decayKm(frame.value)))
watch(frame, () => (pin.value = null))

const { now } = useServerClock(true)

const LATE_MS = 3000
const reveals = ref(0)
const startedAt = ref(Date.now())
function replay(late: boolean): void {
  startedAt.value = Date.now() - (late ? revealTimeline(pins.value.length).end + LATE_MS : 0)
  reveals.value++
}
watch([pins, () => scene.view, () => scene.globe], () => replay(false))
</script>

<template>
  <div class="lab">
    <main>
      <GuessMap
        v-if="scene.view === 'guess'"
        :key="`${frame.id} ${scene.globe}`"
        :frame
        :globe="scene.globe"
        :pin
        :circle-km="circleKm"
        :color="0"
        :disabled="scene.locked"
        @pin="pin = $event"
      />
      <RevealMap v-else :key="reveals" :frame :globe="scene.globe" :place :pins :started-at="startedAt" :now />
    </main>

    <aside v-if="!query.has('bare')">
      <h1>Map lab</h1>
      <fieldset class="themes">
        <legend>Theme</legend>
        <button
          v-for="id in THEMES"
          :key="id"
          type="button"
          class="theme"
          :data-theme="id"
          :aria-pressed="id === theme"
          @click="setTheme(id)"
        >
          <span class="name">{{ ABOUT[id].name }}</span>
          <span class="words">{{ ABOUT[id].words }}</span>
          <span class="chips"><i class="accent">Lock in</i><i class="good">+4,210</i><i class="bad">0:07</i></span>
        </button>
      </fieldset>

      <fieldset>
        <legend>Moment</legend>
        <div class="row">
          <label><input v-model="scene.view" type="radio" value="guess" />Guess</label>
          <label><input v-model="scene.view" type="radio" value="reveal" />Reveal</label>
        </div>
      </fieldset>

      <label class="labelled">
        Frame
        <select v-model="scene.frameId">
          <optgroup v-for="level in FRAME_LEVELS" :key="level" :label="level">
            <option v-for="{ id, name } in frames.filter((f) => f.level === level)" :key="id" :value="id">
              {{ name }}
            </option>
          </optgroup>
        </select>
      </label>
      <label><input v-model="scene.globe" type="checkbox" />Globe for the world</label>

      <template v-if="scene.view === 'guess'">
        <label class="labelled">
          Confidence circle
          <select v-model="scene.circle">
            <option :value="null">None</option>
            <option v-for="circle in CIRCLES" :key="circle" :value="circle">{{ circle }}</option>
          </select>
        </label>
        <label><input v-model="scene.locked" type="checkbox" />Locked in</label>
        <p v-if="pin" class="note" data-testid="pin">Pin at {{ pin.lat.toFixed(2) }}, {{ pin.lon.toFixed(2) }}</p>
        <p v-if="circleKm" class="note">Radius {{ formatDistance(circleKm) }}</p>
      </template>
      <template v-else>
        <label class="labelled">
          Pins
          <select v-model.number="scene.pins">
            <option v-for="count in PIN_COUNTS" :key="count" :value="count">{{ count }}</option>
          </select>
        </label>
        <label class="labelled">
          Where they are
          <select v-model="scene.spread">
            <option v-for="(name, id) in SPREADS" :key="id" :value="id">{{ name }}</option>
          </select>
        </label>
        <div class="row">
          <button type="button" class="action" @click="replay(false)">Play again</button>
          <button type="button" class="action quiet" @click="replay(true)">Join late</button>
        </div>
      </template>
    </aside>
  </div>
</template>

<style scoped>
.lab {
  display: grid;
  grid-template-columns: 1fr 290px;
  height: 100dvh;
  background: var(--bg);
  color: var(--ink);
  font: 1rem/1.4 var(--font-body);
}
.lab:not(:has(aside)) {
  display: block;
}
main {
  height: 100%;
  min-height: 0;
}
aside {
  display: grid;
  gap: 16px;
  align-content: start;
  padding: 18px;
  overflow-y: auto;
  border-left: 1px solid var(--line);
}
h1 {
  font: 1.9rem/1 var(--font-display);
}
legend,
.labelled {
  color: var(--ink-soft);
}
.themes {
  display: grid;
  gap: 10px;
}
.theme {
  display: grid;
  gap: 2px;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
  color: var(--ink);
  font: inherit;
  font-family: var(--font-body);
  text-align: left;
  cursor: pointer;
}
.theme[aria-pressed='true'] {
  outline: 3px solid var(--accent);
  outline-offset: 2px;
}
.theme .name {
  font: 1.35rem/1.2 var(--font-display);
}
.theme .words {
  color: var(--ink-soft);
  font-size: 0.9rem;
}
.chips {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-top: 6px;
  font-weight: 700;
}
.chips i {
  font-style: normal;
}
.accent {
  padding: 2px 10px;
  border-radius: var(--radius);
  background: var(--accent);
  color: var(--accent-ink);
}
.good {
  color: var(--good);
}
.bad {
  color: var(--bad);
}
.row {
  display: flex;
  gap: 16px;
}
.labelled {
  display: grid;
  gap: 4px;
}
input {
  margin-right: 0.5em;
  accent-color: var(--accent);
}
select,
.action {
  min-height: 40px;
  padding: 0 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
}
.action {
  flex: 1;
  border-color: transparent;
  background: var(--accent);
  color: var(--accent-ink);
  font-weight: 700;
  cursor: pointer;
}
.action.quiet {
  border-color: var(--line);
  background: var(--surface);
  color: var(--ink);
}
.note {
  color: var(--ink-soft);
}
@media (max-width: 760px) {
  .lab {
    grid-template: 62dvh 1fr / 1fr;
  }
  aside {
    border-left: 0;
    border-top: 1px solid var(--line);
  }
}
</style>
