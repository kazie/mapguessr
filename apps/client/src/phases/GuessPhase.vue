<script setup lang="ts">
import {
  circleRadiusKm,
  decayKm,
  type Circle,
  type ClientMessage,
  type LatLon,
  type PhaseOf,
  type RoomView,
} from '@mapguessr/shared'
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import CheckMark from '@/components/CheckMark.vue'
import CirclePicker from '@/components/CirclePicker.vue'
import QuestionBar from '@/components/QuestionBar.vue'
import { createPinSender } from '@/connection/pinSender.ts'
import { waitingFor } from '@/lib/guessing.ts'
import { GuessMap } from '@/lib/maps.ts'

const { view, phase, online } = defineProps<{ view: RoomView; phase: PhaseOf<'guess'>; online: boolean }>()
const emit = defineEmits<{ send: [message: ClientMessage] }>()

// The pin lives here while it moves. The server's copy matters when the page opens in the middle of a round.
const place = shallowRef<LatLon | null>(phase.yourPin)
const circle = shallowRef<Circle | null>(phase.yourPin?.circle ?? null)
const sender = createPinSender((pin) => emit('send', { type: 'pin', ...pin }))
onBeforeUnmount(sender.cancel)

const you = computed(() => view.players.find(({ id }) => id === view.youId))
const isIn = (ids: readonly string[]) => view.youId !== null && ids.includes(view.youId)
const state = computed(() => {
  if (!isIn(phase.playingIds)) return 'watching'
  return isIn(phase.lockedIds) ? 'locked' : 'placing'
})
/** Once it is locked, the server's copy is the one that counts. */
const shownPin = computed(() =>
  state.value === 'locked' ? phase.yourPin : place.value && { ...place.value, circle: circle.value },
)
const circleKm = computed(() => {
  const size = shownPin.value?.circle
  return size ? circleRadiusKm(size, decayKm(phase.frame)) : null
})

function pushPin() {
  if (place.value && state.value === 'placing') {
    sender.push({ lat: place.value.lat, lon: place.value.lon, circle: circle.value })
  }
}
function movePin(to: LatLon) {
  place.value = to
  pushPin()
}
watch(circle, pushPin)
/** The lock is on its way. */
const isLocking = ref(false)
watch(
  () => online,
  (isOnline) => {
    // A pin moved while offline was never sent, and a lock may have been lost with the connection.
    if (isOnline) pushPin()
    else isLocking.value = false
  },
)

function lock() {
  isLocking.value = true
  sender.flush()
  emit('send', { type: 'lock' })
}
</script>

<template>
  <main class="guess">
    <QuestionBar :phase />
    <div class="chequered-edge">
      <GuessMap
        :frame="phase.frame"
        :globe="view.settings.globe"
        :pin="shownPin"
        :circle-km="circleKm"
        :color="you?.color ?? 0"
        :disabled="state !== 'placing' || isLocking"
        @pin="movePin"
      />
    </div>
    <div class="panel">
      <p v-if="state === 'watching'" class="state">You play from the next question</p>
      <p v-else-if="state === 'locked'" class="state locked"><CheckMark /> You have locked in</p>
      <template v-else>
        <CirclePicker v-if="view.settings.circles" v-model="circle" :disabled="!place || isLocking" />
        <button type="button" class="button primary lock" :disabled="!place || !online || isLocking" @click="lock">
          {{ place ? 'Lock in' : 'Tap the map to place your pin' }}
        </button>
      </template>
      <p v-if="view.players.length > 1" class="waiting soft">{{ waitingFor(view, phase) }}</p>
    </div>
  </main>
</template>

<style scoped>
.guess {
  position: relative;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  height: 100dvh;
}

.panel {
  display: grid;
  gap: 0.5rem;
  padding: 0.625rem 1rem max(0.625rem, env(safe-area-inset-bottom));
  border-top: 1px solid var(--ink-soft);
  background: var(--surface);
  text-align: center;
}

.lock {
  min-height: 3.25rem;
  font-size: 1.125rem;
}

.state {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  font-size: 1.125rem;
  font-weight: 700;
}

.locked {
  color: var(--good);
}

.waiting {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 0.9375rem;
}

@media (min-width: 48rem) {
  .guess {
    grid-template-rows: auto minmax(0, 1fr);
  }

  .panel {
    position: absolute;
    bottom: 2.25rem;
    left: 50%;
    width: 25rem;
    padding: 0.875rem;
    border: 1px solid var(--ink-soft);
    border-radius: var(--radius);
    box-shadow: var(--shadow);
    transform: translateX(-50%);
  }
}
</style>
