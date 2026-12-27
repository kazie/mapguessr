import { once } from 'node:events'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  ALIVE_EVERY_MS,
  DEFAULT_SETTINGS,
  type ClientMessage,
  type Phase,
  type RoomView,
  type ServerMessage,
} from '@mapguessr/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WebSocket } from 'ws'
import { openDb, type DB } from '../src/db.ts'
import { getQuestion, insertQuestion } from '../src/questions.ts'
import { startServer, type RunningServer, type ServerOptions } from '../src/server.ts'
import { FRAMES, makeQuestion, secretOf, SPOT } from './support.ts'

let db: DB
let dir: string
let server: RunningServer
let sockets: WebSocket[]

const start = async (change: Partial<ServerOptions> = {}) =>
  startServer({
    port: 0,
    host: '127.0.0.1',
    db,
    frames: FRAMES,
    tilesDir: join(dir, 'tiles'),
    clientDir: join(dir, 'client'),
    trustProxy: false,
    waitScale: 0.001,
    ...change,
  })

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'mapguessr-'))
  mkdirSync(join(dir, 'client', 'assets'), { recursive: true })
  mkdirSync(join(dir, 'client', 'fonts', 'Noto Sans'), { recursive: true })
  mkdirSync(join(dir, 'tiles'))
  writeFileSync(join(dir, 'client', 'index.html'), '<title>Mapguessr</title>')
  writeFileSync(join(dir, 'client', 'assets', 'app-123.js'), `console.log(${'1 + '.repeat(1000)}1)`)
  writeFileSync(join(dir, 'client', 'fonts', 'Noto Sans', '0-255.pbf'), 'glyphs')
  writeFileSync(join(dir, 'tiles', 'world.pmtiles'), 'PMTiles and more')
  writeFileSync(join(dir, 'secret.txt'), 'secret')
  db = openDb(':memory:')
  for (const id of ['a', 'b']) insertQuestion(db, makeQuestion(id))
  sockets = []
  server = await start()
})
afterEach(async () => {
  for (const socket of sockets) socket.terminate()
  await server.stop()
  db.close()
  rmSync(dir, { recursive: true })
})

const url = (path: string) => `http://127.0.0.1:${server.port}${path}`
const get = (path: string, headers: Record<string, string> = {}) => fetch(url(path), { headers })
const post = (path: string, body?: unknown, headers: Record<string, string> = {}) =>
  fetch(url(path), { method: 'POST', body: JSON.stringify(body), headers })

async function newRoom(): Promise<string> {
  const response = await post('/api/rooms')
  expect(response.status).toBe(201)
  const body: unknown = await response.json()
  if (typeof body !== 'object' || body === null || !('code' in body) || typeof body.code !== 'string')
    throw new Error('No room code')
  return body.code
}

/** A real browser's side of the socket. */
class Client {
  readonly received: ServerMessage[] = []
  readonly socket: WebSocket
  closeCode: number | undefined
  #onChange = () => {}

  constructor(code: string) {
    this.socket = new WebSocket(`${url('/ws').replace('http', 'ws')}?room=${code}`)
    sockets.push(this.socket)
    this.socket.on('message', (data) => {
      this.received.push(JSON.parse(data.toString()))
      this.#onChange()
    })
    this.socket.on('close', (code) => {
      this.closeCode = code
      this.#onChange()
    })
    this.socket.on('error', () => {})
  }

  static async join(code: string, name: string): Promise<Client> {
    const client = await Client.hello(code, name)
    client.send({ type: 'join', name })
    await client.until(({ youId }) => youId !== null)
    return client
  }

  static async hello(code: string, name: string): Promise<Client> {
    const client = new Client(code)
    await client.opened()
    client.send({ type: 'hello', as: 'play', key: secretOf(name) })
    await client.until(() => true)
    return client
  }

  opened(): Promise<void> {
    return new Promise((resolve) => this.socket.once('open', resolve))
  }

  send(message: ClientMessage): void {
    this.socket.send(JSON.stringify(message))
  }

  get view(): RoomView | undefined {
    return this.received.findLast((message) => message.type === 'view')?.view
  }

  /** Waits until the newest view is as wanted. */
  async until(wanted: (view: RoomView) => boolean): Promise<RoomView> {
    await this.waitFor(() => this.view !== undefined && wanted(this.view))
    if (!this.view) throw new Error('No view')
    return this.view
  }

  async phase(kind: Phase['kind']): Promise<RoomView> {
    return this.until(({ phase }) => phase.kind === kind)
  }

  async waitFor(done: () => boolean): Promise<void> {
    while (!done()) await new Promise<void>((resolve) => (this.#onChange = resolve))
  }

  async closed(): Promise<number | undefined> {
    await this.waitFor(() => this.closeCode !== undefined)
    return this.closeCode
  }
}

describe('a game over real sockets', () => {
  it('is played to the end, can be read back, and its questions disputed by who played', async () => {
    const code = await newRoom()
    const ann = await Client.join(code, 'Ann')
    const bo = await Client.join(code, 'Bo')
    const screen = new Client(code)
    await screen.opened()
    screen.send({ type: 'hello', as: 'screen' })

    ann.send({ type: 'settings', settings: { ...DEFAULT_SETTINGS, rounds: 5, breakSec: null } })
    ann.send({ type: 'start' })
    for (const index of [0, 1]) {
      const inRound = ({ phase }: RoomView) => phase.kind === 'guess' && phase.round.index === index
      await Promise.all([ann.until(inRound), bo.until(inRound)])
      for (const client of [ann, bo]) {
        client.send({ type: 'pin', ...SPOT, circle: null })
        client.send({ type: 'lock' })
      }
      expect((await bo.phase('reveal')).phase).toMatchObject({ results: [{ distanceKm: 0 }, { distanceKm: 0 }] })
      await new Promise((resolve) => setTimeout(resolve, 30))
      ann.send({ type: 'next' })
    }
    const { phase } = await screen.phase('final')
    if (phase.kind !== 'final') return
    expect(phase.ranking).toHaveLength(2)

    const recap = await get(`/api/games/${phase.gameId}`)
    expect(recap.headers.get('content-type')).toMatch('application/json')
    expect(await recap.json()).toMatchObject({ id: phase.gameId, players: [{}, {}], rounds: [{}, {}] })

    const dispute = (name: string) =>
      post('/api/questions/a/disputes', { key: secretOf(name), message: 'It is somewhere else' })
    expect((await dispute('Stranger')).status).toBe(403)
    expect((await dispute('Ann')).status).toBe(200)
    expect(getQuestion(db, 'a')?.status).toBe('active')
    expect((await dispute('Bo')).status).toBe(200)
    expect(getQuestion(db, 'a')?.status).toBe('disputed')
  })

  it('notices a lost connection and takes the player back', async () => {
    const code = await newRoom()
    const ann = await Client.join(code, 'Ann')
    const bo = await Client.join(code, 'Bo')
    bo.socket.terminate()
    await ann.until(({ players }) => players[1]?.connected === false)
    const again = await Client.hello(code, 'Bo')
    expect(again.view?.youId).toBe(bo.view?.youId)
    await ann.until(({ players }) => players[1]?.connected === true)
  })
})

describe('sockets', () => {
  it('say goodbye for a room that does not exist', async () => {
    const client = new Client('ZZZZ')
    await client.closed()
    expect(client.received).toEqual([{ type: 'bye', reason: 'no-room' }])
  })

  it('want a hello first and understand only the protocol', async () => {
    const client = new Client(await newRoom())
    await client.opened()
    client.send({ type: 'lock' })
    client.socket.send('not json')
    client.socket.send(JSON.stringify({ type: 'hello', as: 'play', key: 'short' }))
    await client.waitFor(() => client.received.length === 3)
    expect(client.received.map(({ type }) => type)).toEqual(['error', 'error', 'error'])
  })

  it('close on a message that is too long, and on far too many', async () => {
    const code = await newRoom()
    const long = await Client.join(code, 'Ann')
    long.socket.send('x'.repeat(10_000))
    expect(await long.closed()).toBe(1009)
    const busy = await Client.join(code, 'Bo')
    for (let i = 0; i < 400; i++) busy.send({ type: 'lock' })
    expect(await busy.closed()).toBe(1008)
  })

  it('are only at /ws', async () => {
    const socket = new WebSocket(url('/elsewhere').replace('http', 'ws'))
    const status = await new Promise((resolve) => {
      socket.on('unexpected-response', (_request, response) => resolve(response.statusCode))
    })
    expect(status).toBe(404)
  })

  it('are closed for a restart when the server stops, and nothing touches the database after that', async () => {
    const errors = vi.spyOn(console, 'error')
    const client = await Client.join(await newRoom(), 'Ann')
    await server.stop()
    db.close()
    expect(await client.closed()).toBe(1001)
    expect(client.received.some(({ type }) => type === 'bye')).toBe(false)
    expect(errors).not.toHaveBeenCalled()
    errors.mockRestore()
    db = openDb(':memory:')
    server = await start()
  })
})

describe('the HTTP API', () => {
  it('knows which rooms exist', async () => {
    const code = await newRoom()
    expect(await (await get(`/api/rooms/${code.toLowerCase()}`)).json()).toEqual({ exists: true })
    expect(await (await get('/api/rooms/ZZZZ')).json()).toEqual({ exists: false })
    expect(await (await get('/api/health')).json()).toEqual({ ok: true })
  })

  it('answers with an error for what it does not have', async () => {
    expect((await get('/api/games/nope')).status).toBe(404)
    expect((await get('/api/nope')).status).toBe(404)
  })

  it('refuses a dispute that is incomplete or too large', async () => {
    expect((await post('/api/questions/a/disputes', { message: 'Wrong' })).status).toBe(400)
    const message = 'x'.repeat(10_000)
    expect((await post('/api/questions/a/disputes', { key: secretOf('Ann'), message })).status).toBe(413)
  })
})

describe('files', () => {
  it('serves the page for the client’s own addresses, never from a cache', async () => {
    for (const path of ['/', '/room/ABCD', '/game/1']) {
      const response = await get(path)
      expect(response.status).toBe(200)
      expect(response.headers.get('cache-control')).toBe('no-cache')
      expect(await response.text()).toContain('Mapguessr')
    }
  })

  it('lets browsers keep files whose name has a hash, and compresses them', async () => {
    const response = await get('/assets/app-123.js', { 'accept-encoding': 'gzip' })
    expect(response.headers.get('cache-control')).toContain('immutable')
    expect(response.headers.get('content-encoding')).toBe('gzip')
    expect(await response.text()).toContain('console.log')
  })

  it('serves names with spaces, as fonts have', async () => {
    expect(await (await get('/fonts/Noto%20Sans/0-255.pbf')).text()).toBe('glyphs')
  })

  it('fails for a missing file and outside the folder', async () => {
    for (const path of ['/assets/old.js', '/..%2fsecret.txt', '/%2e%2e/secret.txt', '/tiles/atlantis.pmtiles'])
      expect((await get(path)).status).toBe(404)
  })

  it('serves parts of map files', async () => {
    const response = await get('/tiles/world.pmtiles', { range: 'bytes=0-6' })
    expect(response.status).toBe(206)
    expect(await response.text()).toBe('PMTiles')
  })

  it('forbids other hosts and lets the map start its worker', async () => {
    const response = await get('/')
    await response.text()
    const policy = response.headers.get('content-security-policy')
    expect(policy).toContain("default-src 'self'")
    expect(policy).toContain("worker-src 'self' blob:")
    expect(policy).not.toMatch(/https?:|\*/)
  })
})

describe('bad and dead connections', () => {
  it.each(['/elsewhere', '/ws?room=ZZZZ'])('survives a client that hangs up while it asks for %s', async (path) => {
    for (let i = 0; i < 20; i++) {
      const socket = connect(server.port, '127.0.0.1')
      socket.on('error', () => {})
      await once(socket, 'connect')
      const key = 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13'
      socket.write(`GET ${path} HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n${key}\r\n\r\n`)
      socket.resetAndDestroy()
    }
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect((await get('/api/health')).status).toBe(200)
  })

  it('tells a page regularly that it is there, and drops one that stops answering', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try {
      const code = await newRoom()
      const [awake, asleep] = [await Client.join(code, 'Anna'), await Client.join(code, 'Bo')]
      asleep.socket.pong = () => {}
      asleep.socket.on('ping', () => {})
      for (let beat = 0; beat < 4; beat++) {
        vi.advanceTimersByTime(ALIVE_EVERY_MS)
        await new Promise((resolve) => setTimeout(resolve, 30))
      }
      expect(awake.received.filter(({ type }) => type === 'alive')).toHaveLength(4)
      expect(awake.closeCode).toBeUndefined()
      expect(asleep.closeCode).toBeDefined()
    } finally {
      vi.useRealTimers()
    }
  })
})

it('keeps one address from taking all the rooms', async () => {
  await server.stop()
  server = await start({ trustProxy: true })
  const statuses = async (address: string, count: number) => {
    const answers = []
    for (let i = 0; i < count; i++)
      answers.push((await post('/api/rooms', undefined, { 'X-Forwarded-For': address })).status)
    return answers
  }
  expect(await statuses('203.0.113.1', 21)).toEqual([...Array(20).fill(201), 503])
  expect(await statuses('203.0.113.2', 1)).toEqual([201])
})
