import {
  inject,
  onScopeDispose,
  provide,
  readonly,
  ref,
  toValue,
  watch,
  type InjectionKey,
  type MaybeRefOrGetter,
  type Ref,
} from 'vue'

export type Now = Readonly<Ref<number>>

/**
 * The server's time in ms, moving every frame while `running`. Read it inside a `computed` that rounds or compares:
 * a component that reads it directly renders 60 times a second.
 */
export function useServerClock(running: MaybeRefOrGetter<boolean>) {
  let offset = 0
  let synced = false
  let frame = 0
  const now = ref(Date.now())

  const update = () => {
    now.value = Date.now() + offset
  }
  const tick = () => {
    update()
    frame = requestAnimationFrame(tick)
  }

  watch(
    () => toValue(running),
    (on) => {
      cancelAnimationFrame(frame)
      if (on) tick()
    },
    { immediate: true },
  )
  onScopeDispose(() => cancelAnimationFrame(frame))

  return {
    now: readonly(now),
    /** Delivery only ever makes a sample too low, so the highest one since `reset` is the closest. */
    sync(serverNow: number) {
      const sample = serverNow - Date.now()
      offset = synced ? Math.max(offset, sample) : sample
      synced = true
      update()
    },
    reset() {
      synced = false
    },
  }
}

const NOW: InjectionKey<Now> = Symbol('server time')

export const provideNow = (now: Now): void => provide(NOW, now)

export function useNow(): Now {
  const now = inject(NOW)
  if (!now) throw new Error('useNow needs a page that calls provideNow')
  return now
}
