<script setup lang="ts">
import { revealTimeline, type Frame, type Place } from '@mapguessr/shared'
import { computed } from 'vue'
import { useNow } from '@/connection/serverClock.ts'
import { RevealMap } from '@/lib/maps.ts'
import type { RevealPin } from '@/lib/revealPins.ts'

/** Holds the map alone, because it renders on every frame. */
const props = withDefaults(
  defineProps<{
    frame: Frame
    globe: boolean
    place: Place
    pins: RevealPin[]
    startedAt: number
    controls?: boolean
  }>(),
  { controls: true },
)
const clock = useNow()
/** Stops when the animation is over, so that the map rests during the break. */
const now = computed(() => Math.min(clock.value, props.startedAt + revealTimeline(props.pins.length).end))
</script>

<template>
  <div class="chequered-edge"><RevealMap :frame :globe :place :pins :started-at :now :controls /></div>
</template>
