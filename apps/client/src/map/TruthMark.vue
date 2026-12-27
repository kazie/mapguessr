<script setup lang="ts">
import type { Theme } from '@/themes/index.ts'

/** Marks the true place in the theme's own way: an X on the atlas, a target lock in mission control, a star in clean. */
defineProps<{ theme: Theme }>()
</script>

<template>
  <div class="truth-mark" :class="theme">
    <i class="wave"></i>
    <i class="wave late"></i>
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <template v-if="theme === 'atlas'">
        <path class="halo" d="M11 12C18 19 29 30 37 37M37 11C29 19 18 29 11 37" />
        <path class="mark" d="M11 12C18 19 29 30 37 37M37 11C29 19 18 29 11 37" />
      </template>
      <template v-else-if="theme === 'mission'">
        <g class="halo">
          <circle cx="24" cy="24" r="13" />
          <path d="M24 3v12M24 33v12M3 24h12M33 24h12" />
        </g>
        <g class="mark">
          <circle cx="24" cy="24" r="13" />
          <path d="M24 3v12M24 33v12M3 24h12M33 24h12" />
        </g>
        <circle class="core" cx="24" cy="24" r="3.5" />
      </template>
      <path
        v-else
        class="star"
        d="M24 5.5l5.6 11.6 12.7 1.7-9.3 8.9 2.3 12.7L24 34.2l-11.3 6.2L15 27.7l-9.3-8.9 12.7-1.7z"
      />
    </svg>
  </div>
</template>

<style scoped>
.truth-mark {
  position: relative;
  width: calc(48px * var(--mark-scale, 1));
  height: calc(48px * var(--mark-scale, 1));
  color: var(--accent);
}
.atlas {
  color: var(--bad);
}
svg {
  position: relative;
  display: block;
  overflow: visible;
  filter: drop-shadow(0 1px 2px rgb(0 0 0 / 0.5));
}
.halo,
.mark {
  fill: none;
  stroke-linecap: round;
}
.halo {
  stroke: var(--surface);
  stroke-width: 11;
}
.mark {
  stroke: currentColor;
  stroke-width: 6;
}
.mission .halo {
  stroke-width: 6;
}
.mission .mark {
  stroke-width: 2.5;
}
.core {
  fill: currentColor;
}
.star {
  fill: var(--accent);
  stroke: #fff;
  stroke-width: 3;
  stroke-linejoin: round;
}
.wave {
  position: absolute;
  inset: 0;
  border: 3px solid currentColor;
  border-radius: 50%;
  opacity: 0;
  animation: wave 1.5s cubic-bezier(0.1, 0.6, 0.3, 1) 0.24s;
}
.late {
  animation-delay: 0.5s;
}
svg {
  animation: land 0.6s cubic-bezier(0.2, 1.4, 0.4, 1) backwards;
}
@keyframes land {
  from {
    transform: scale(4) rotate(-40deg);
    opacity: 0;
  }
}
@keyframes wave {
  from {
    transform: scale(0.4);
    opacity: 1;
  }
  to {
    transform: scale(6);
    opacity: 0;
  }
}
</style>
