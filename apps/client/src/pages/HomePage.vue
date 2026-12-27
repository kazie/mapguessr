<script setup lang="ts">
import { MAX_PLAYERS, ROOM_CODE_RE } from '@mapguessr/shared'
import { computed, ref, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import GlobeLines from '@/components/GlobeLines.vue'
import ThemePicker from '@/components/ThemePicker.vue'
import { checkRoom, createRoom } from '@/lib/api.ts'

const router = useRouter()
const typed = ref('')
const code = computed(() => typed.value.trim().toUpperCase())
const problem = shallowRef<string | null>(null)
const busy = shallowRef(false)

async function join() {
  if (!ROOM_CODE_RE.test(code.value)) {
    problem.value = 'A code is four letters, without I and O.'
    return
  }
  busy.value = true
  problem.value = await checkRoom(code.value)
  busy.value = false
  if (problem.value === null) await router.push(`/room/${code.value}`)
}

async function host() {
  busy.value = true
  const room = await createRoom()
  busy.value = false
  if ('code' in room) await router.push(`/room/${room.code}`)
  else problem.value = room.problem
}
</script>

<template>
  <div class="home">
    <GlobeLines class="globe" />
    <main>
      <h1>Mapguessr</h1>
      <p class="what">
        Read a question, find the place on a map without names, and drop your pin closer than everyone else.
      </p>
      <form @submit.prevent="join">
        <label for="code">Game code</label>
        <div class="line">
          <input
            id="code"
            v-model="typed"
            class="field code"
            maxlength="4"
            size="4"
            autocomplete="off"
            autocapitalize="characters"
            spellcheck="false"
            enterkeyhint="go"
            :aria-invalid="problem !== null"
            aria-describedby="problem"
            @input="problem = null"
          />
          <button class="button primary" :disabled="busy || !code">Join</button>
        </div>
        <p id="problem" class="problem" role="alert">{{ problem }}</p>
      </form>
      <p class="host">
        <button type="button" class="button" :disabled="busy" @click="host">Host a new game</button>
        <span class="soft">For one person or up to {{ MAX_PLAYERS }}.</span>
      </p>
    </main>
    <ThemePicker class="look" />
  </div>
</template>

<style scoped>
.home {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: grid;
  grid-template-rows: 1fr auto;
  gap: 2rem;
  min-height: 100dvh;
  padding: max(1.5rem, env(safe-area-inset-top)) clamp(1.25rem, 7vw, 7rem) max(1rem, env(safe-area-inset-bottom));
}

.look {
  margin: 0 calc(-1 * clamp(1.25rem, 7vw, 7rem)) calc(-1 * max(1rem, env(safe-area-inset-bottom)));
  padding: 0.25rem clamp(1.25rem, 7vw, 7rem) max(0.25rem, env(safe-area-inset-bottom));
  border-top: 1px solid var(--line);
  background: var(--bg);
}

.globe {
  position: absolute;
  z-index: -1;
  top: 50%;
  left: 52%;
  width: max(62vw, 110vh);
  transform: translateY(-50%);
}

main {
  align-self: center;
  display: grid;
  gap: 1.5rem;
  max-width: 27rem;
}

h1 {
  font-size: clamp(3.25rem, 9vw, 6rem);
  line-height: 0.95;
}

.what {
  font-size: 1.25rem;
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

.line .button {
  min-width: 6rem;
  font-size: 1.125rem;
}

.code {
  width: 9.5rem;
  min-height: 3.5rem;
  font-family: var(--font-display);
  font-size: 1.875rem;
  letter-spacing: 0.15em;
  text-transform: uppercase;
}

.problem {
  min-height: 1.5rem;
  color: var(--bad);
}

.host {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
}

@media (max-width: 47.99rem) {
  .globe {
    top: auto;
    bottom: -58vw;
    left: 10vw;
    width: 125vw;
    transform: none;
  }

  main {
    align-self: start;
    padding-top: 8vh;
  }
}
</style>
