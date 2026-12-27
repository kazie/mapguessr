/** Calls `onSilent` once when nothing was heard for `limitMs`. */
export function createSilenceWatch(limitMs: number, onSilent: () => void) {
  let heardAt = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  function stop() {
    clearTimeout(timer)
    timer = undefined
  }

  function giveUp() {
    stop()
    onSilent()
  }

  return {
    /** Starts the wait, or starts it over. */
    heard() {
      stop()
      heardAt = Date.now()
      timer = setTimeout(giveUp, limitMs)
    },
    /** For when a page wakes up: until then the browser may have held its timers back. */
    check() {
      if (timer !== undefined && Date.now() - heardAt >= limitMs) giveUp()
    },
    stop,
  }
}
