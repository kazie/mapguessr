import type { Pin } from '@mapguessr/shared'

const PIN_INTERVAL_MS = 200

/** Limits how often a dragged pin is sent. The newest position always gets there, at the latest with `flush`. */
export function createPinSender(send: (pin: Pin) => void) {
  let waiting: Pin | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  function push(pin: Pin) {
    if (timer !== undefined) {
      waiting = pin
      return
    }
    send(pin)
    timer = setTimeout(() => {
      timer = undefined
      sendWaiting()
    }, PIN_INTERVAL_MS)
  }

  function sendWaiting() {
    if (!waiting) return
    const pin = waiting
    waiting = undefined
    push(pin)
  }

  function flush() {
    clearTimeout(timer)
    timer = undefined
    sendWaiting()
  }

  return { push, flush, cancel: () => clearTimeout(timer) }
}
