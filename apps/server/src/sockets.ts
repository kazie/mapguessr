import type { Server } from 'node:http'
import type { Duplex } from 'node:stream'
import { ALIVE_EVERY_MS, ClientMessageSchema, type ClientMessage, type ServerMessage } from '@mapguessr/shared'
import { WebSocketServer, type RawData, type WebSocket } from 'ws'
import { clientAddress, rateLimiter, type RateLimit } from './clients.ts'
import { hashKey } from './keys.ts'
import type { Room, Session } from './room.ts'
import type { Rooms } from './rooms.ts'

const MAX_MESSAGE_BYTES = 4096
/** Pings in a row that may go unanswered before a connection counts as dead. */
const MAX_MISSED_PINGS = 2
const HELLO_WITHIN_MS = 10_000
/** How long a client gets to answer when the server closes the connection. */
const GOODBYE_MS = 2000
/** Moving a pin sends a message each time, so this is far above what a player does. */
const MESSAGES: RateLimit = { max: 300, windowMs: 10_000 }
/** A whole office can share one address and reconnect at once. */
const CONNECTIONS: RateLimit = { max: 300, windowMs: 60_000 }

/** https://developer.mozilla.org/docs/Web/API/CloseEvent/code */
const CLOSE = { normal: 1000, goingAway: 1001, policy: 1008 } as const

export interface SocketDeps {
  rooms: Rooms
  trustProxy: boolean
}

/** Serves `/ws?room=CODE` on the HTTP server. The function it returns closes every connection. */
export function serveSockets(server: Server, { rooms, trustProxy }: SocketDeps): () => void {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES })
  const allowed = rateLimiter(CONNECTIONS)

  server.on('upgrade', (request, socket, head) => {
    // Without a listener, a client that hangs up at the wrong moment would end the whole process.
    socket.on('error', () => socket.destroy())
    const url = URL.parse(request.url ?? '', 'http://localhost')
    if (url?.pathname !== '/ws') return refuse(socket, '404 Not Found')
    if (!allowed(clientAddress(request, trustProxy))) return refuse(socket, '429 Too Many Requests')
    sockets.handleUpgrade(request, socket, head, (ws) => {
      keepAlive(ws)
      const room = rooms.get(url.searchParams.get('room') ?? '')
      if (room) return serveSocket(ws, room)
      send(ws, { type: 'bye', reason: 'no-room' })
    })
  })

  return () => {
    for (const ws of sockets.clients) {
      ws.close(CLOSE.goingAway)
      setTimeout(() => ws.terminate(), GOODBYE_MS).unref()
    }
  }
}

function refuse(socket: Duplex, status: string): void {
  socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`, () => socket.destroy())
}

function send(ws: WebSocket, message: ServerMessage): void {
  if (ws.readyState !== ws.OPEN) return
  ws.send(JSON.stringify(message))
  if (message.type === 'bye') ws.close(CLOSE.normal)
}

function serveSocket(ws: WebSocket, room: Room): void {
  let session: Session | undefined
  const allowed = rateLimiter(MESSAGES)
  const helloDue = setTimeout(() => ws.close(CLOSE.policy, 'No hello'), HELLO_WITHIN_MS)

  ws.on('message', (data) => {
    if (!allowed('')) return ws.close(CLOSE.policy, 'Too many messages')
    const message = parse(data)
    if (!message) return send(ws, { type: 'error', message: 'The game did not understand that.' })
    if (message.type !== 'hello') {
      if (session) return session.receive(message)
      return send(ws, { type: 'error', message: 'Say hello first.' })
    }
    if (session) return
    clearTimeout(helloDue)
    session = room.enter({ send: (reply) => send(ws, reply) }, message.as === 'play' ? hashKey(message.key) : null)
  })
  ws.on('close', () => {
    clearTimeout(helloDue)
    session?.leave()
  })
}

function parse(data: RawData): ClientMessage | undefined {
  let json: unknown
  try {
    json = JSON.parse(data.toString())
  } catch {
    return undefined
  }
  return ClientMessageSchema.safeParse(json).data
}

/**
 * Notices connections that died without closing, such as a phone that lost its network. Pages can't see pings, so they get
 * a message as well and can notice the same.
 */
function keepAlive(ws: WebSocket): void {
  let missed = 0
  const heartbeat = setInterval(() => {
    if (missed === MAX_MISSED_PINGS) return ws.terminate()
    missed++
    ws.ping()
    send(ws, { type: 'alive' })
  }, ALIVE_EVERY_MS)
  ws.on('pong', () => (missed = 0))
  ws.on('close', () => clearInterval(heartbeat))
  // A message that is too long or malformed: ws closes the connection by itself, and `close` follows.
  ws.on('error', () => {})
}
