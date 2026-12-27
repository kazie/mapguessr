import type { ClientMessage, RoomView, ServerMessage } from '@mapguessr/shared'

/** Stands in for the browser's WebSocket. Tests play the server's side. */
export class FakeSocket {
  static opened: FakeSocket[] = []
  static get latest(): FakeSocket {
    const socket = FakeSocket.opened.at(-1)
    if (!socket) throw new Error('No socket was opened')
    return socket
  }

  onopen?: () => void
  onmessage?: (event: { data: string }) => void
  onclose?: () => void
  readonly sent: ClientMessage[] = []
  closed = false

  readonly url: string
  constructor(url: string) {
    this.url = url
    FakeSocket.opened.push(this)
  }
  send(data: string) {
    this.sent.push(JSON.parse(data))
  }
  close() {
    this.closed = true
    this.onclose?.()
  }

  accept(view: RoomView) {
    this.onopen?.()
    this.deliver({ type: 'view', view })
  }
  deliver(message: ServerMessage) {
    this.onmessage?.({ data: JSON.stringify(message) })
  }
  drop() {
    this.onclose?.()
  }
}
