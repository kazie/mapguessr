import { ALIVE_EVERY_MS, type ClientMessage, type RoomView, type ServerMessage } from '@mapguessr/shared'
import { onScopeDispose, shallowRef } from 'vue'
import { parseServerMessage } from './serverMessage.ts'
import { useServerClock } from './serverClock.ts'
import { createSilenceWatch } from './silenceWatch.ts'

export type ByeReason = Extract<ServerMessage, { type: 'bye' }>['reason']
type Hello = Extract<ClientMessage, { type: 'hello' }>

export type ConnectionStatus =
  | { kind: 'connecting' }
  | { kind: 'open' }
  /** The last view is still there, but may be out of date. */
  | { kind: 'reconnecting' }
  | { kind: 'closed'; reason: ByeReason }

const FIRST_RETRY_MS = 500
const MAX_RETRY_MS = 8000
const ERROR_SHOWN_MS = 5000
/** Leaves room for a message that comes late over a bad connection. */
const MAX_SILENCE_MS = 2.5 * ALIVE_EVERY_MS

/** Doubles per attempt. The random part keeps a whole room from returning at the same instant after a restart. */
const retryDelay = (attempt: number): number =>
  Math.min(MAX_RETRY_MS, FIRST_RETRY_MS * 2 ** attempt) * (0.75 + Math.random() * 0.25)

export function useRoomConnection(code: string, hello: Hello) {
  const view = shallowRef<RoomView | null>(null)
  const status = shallowRef<ConnectionStatus>({ kind: 'connecting' })
  const error = shallowRef<string | null>(null)
  const clock = useServerClock(() => view.value !== null && 'round' in view.value.phase && !view.value.paused)

  let socket: WebSocket | undefined
  let attempt = 0
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let errorTimer: ReturnType<typeof setTimeout> | undefined
  const silence = createSilenceWatch(MAX_SILENCE_MS, abandon)

  function connect() {
    clearTimeout(retryTimer)
    retryTimer = undefined
    clock.reset()
    const opened = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/ws?room=${encodeURIComponent(code)}`)
    socket = opened
    silence.heard()
    opened.onopen = () => opened.send(JSON.stringify(hello))
    opened.onmessage = ({ data }) => {
      if (socket !== opened) return
      silence.heard()
      const message = parseServerMessage(data)
      if (message) receive(message)
    }
    opened.onclose = () => {
      if (socket === opened) retryLater()
    }
  }

  function receive(message: ServerMessage) {
    switch (message.type) {
      case 'view':
        attempt = 0
        clock.sync(message.view.now)
        view.value = message.view
        status.value = { kind: 'open' }
        return
      case 'alive':
        return
      case 'error':
        showError(message.message)
        return
      case 'bye':
        status.value = { kind: 'closed', reason: message.reason }
        disconnect()
        return
      default:
        message satisfies never
    }
  }

  /** A dead connection takes the browser minutes to close, so this doesn't wait for `onclose`. */
  function abandon() {
    const dead = socket
    retryLater()
    dead?.close()
  }

  function retryLater() {
    socket = undefined
    silence.stop()
    status.value = { kind: view.value ? 'reconnecting' : 'connecting' }
    retryTimer = setTimeout(connect, retryDelay(attempt++))
  }

  function disconnect() {
    clearTimeout(retryTimer)
    retryTimer = undefined
    silence.stop()
    const closing = socket
    socket = undefined
    closing?.close()
  }

  function showError(message: string) {
    error.value = message
    clearTimeout(errorTimer)
    errorTimer = setTimeout(() => (error.value = null), ERROR_SHOWN_MS)
  }

  /** Dropped while offline: the next view shows what the server knows. */
  function send(message: ClientMessage) {
    if (status.value.kind === 'open') socket?.send(JSON.stringify(message))
  }

  /** Takes the seat back after another tab took it. */
  function reopen() {
    view.value = null
    status.value = { kind: 'connecting' }
    connect()
  }

  /** A phone that wakes up should not sit out the rest of a long delay, or trust a connection that died meanwhile. */
  function wake() {
    silence.check()
    if (retryTimer !== undefined && document.visibilityState === 'visible') connect()
  }
  document.addEventListener('visibilitychange', wake)
  window.addEventListener('online', wake)

  onScopeDispose(() => {
    document.removeEventListener('visibilitychange', wake)
    window.removeEventListener('online', wake)
    clearTimeout(errorTimer)
    disconnect()
  })

  connect()
  return { view, status, error, now: clock.now, send, reopen }
}
