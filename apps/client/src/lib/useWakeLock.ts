import { onBeforeUnmount, onMounted } from 'vue'

/** Keeps the screen on. The browser drops the lock whenever the page is hidden, so it is taken again on return. */
export function useWakeLock(): void {
  let lock: WakeLockSentinel | undefined
  let mounted = false

  async function request() {
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return
    try {
      const granted = await navigator.wakeLock.request('screen')
      if (mounted) lock = granted
      else await granted.release()
    } catch {
      // Refused, for example at low battery. The screen may then turn off as usual.
    }
  }

  onMounted(() => {
    mounted = true
    document.addEventListener('visibilitychange', request)
    void request()
  })
  onBeforeUnmount(() => {
    mounted = false
    document.removeEventListener('visibilitychange', request)
    void lock?.release()
  })
}
