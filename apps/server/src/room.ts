import { randomUUID } from 'node:crypto'
import type { Frame, MatchingQuestions, RoomMessage, ServerMessage } from '@mapguessr/shared'
import type { DB } from './db.ts'
import { dueAt, reduce, refusal } from './game.ts'
import { saveGame } from './games.ts'
import type { KeyHash } from './keys.ts'
import { countMatching, pickQuestions } from './picking.ts'
import { markSeen } from './questions.ts'
import { createState, isRound, memberByKey, type Deal, type Effect, type RoomEvent, type RoomState } from './state.ts'
import { viewFor } from './view.ts'

/** Players, people who haven't joined yet and screens together. */
const MAX_CONNECTIONS = 60

export interface Connection {
  /** Also closes the connection when the message is a `bye`. */
  send(message: ServerMessage): void
}

/** What a connection may do once it is in a room. */
export interface Session {
  receive(message: RoomMessage): void
  leave(): void
}

export interface RoomDeps {
  db: DB
  frames: ReadonlyMap<string, Frame>
  waitScale: number
}

/** Runs one room's rules against real time, connections and the database. */
export class Room {
  readonly code: string
  readonly #deps: RoomDeps
  #state: RoomState
  readonly #browsers = new Map<KeyHash, Connection>()
  readonly #screens = new Set<Connection>()
  /** Who has been sent the current question. */
  #shown: { token: string; to: Set<KeyHash> } | null = null
  #matching: MatchingQuestions
  #timer: NodeJS.Timeout | undefined
  #stopped = false
  /** Since when no browser has been connected. A screen alone doesn't keep a room alive. */
  #emptySince: number | null = Date.now()

  constructor(code: string, deps: RoomDeps) {
    this.code = code
    this.#deps = deps
    this.#state = createState(deps.waitScale)
    this.#matching = countMatching(deps.db, this.#audience())
  }

  get emptySince(): number | null {
    return this.#emptySince
  }

  /** `key` is null for a screen. Undefined when the connection was turned away, after telling it why. */
  enter(connection: Connection, key: KeyHash | null): Session | undefined {
    const refused = this.#refusal(key)
    if (refused) {
      connection.send({ type: 'bye', reason: refused })
      return undefined
    }
    return key === null ? this.#enterScreen(connection) : this.#enterBrowser(connection, key)
  }

  /** Ends the room for everyone in it. */
  close(): void {
    this.stop()
    for (const connection of [...this.#browsers.values(), ...this.#screens])
      connection.send({ type: 'bye', reason: 'no-room' })
    this.#browsers.clear()
    this.#screens.clear()
  }

  /** Nothing happens in the room from now on. Leaves the connections alone, for a server that shuts down. */
  stop(): void {
    this.#stopped = true
    clearTimeout(this.#timer)
  }

  #refusal(key: KeyHash | null): 'kicked' | 'full' | null {
    const returning = key !== null && (this.#browsers.has(key) || memberByKey(this.#state, key))
    if (returning) return null
    if (this.#browsers.size + this.#screens.size >= MAX_CONNECTIONS) return 'full'
    return key === null ? null : refusal(this.#state, key, Date.now())
  }

  #enterScreen(connection: Connection): Session {
    this.#screens.add(connection)
    this.#sendView(connection, null)
    return {
      receive: () => connection.send({ type: 'error', message: 'A screen only watches.' }),
      leave: () => this.#screens.delete(connection),
    }
  }

  #enterBrowser(connection: Connection, key: KeyHash): Session {
    const previous = this.#browsers.get(key)
    this.#browsers.set(key, connection)
    this.#emptySince = null
    previous?.send({ type: 'bye', reason: 'replaced' })

    const toldEveryone = this.#handle({ kind: 'connect', key })
    if (!toldEveryone) this.#sendView(connection, key)

    const isCurrent = () => this.#browsers.get(key) === connection
    return {
      receive: (message) => {
        if (isCurrent()) this.#handle({ kind: 'message', key, message })
      },
      leave: () => {
        if (!isCurrent()) return
        this.#forget(key)
        this.#handle({ kind: 'disconnect', key })
      },
    }
  }

  #forget(key: KeyHash): void {
    this.#browsers.delete(key)
    if (this.#browsers.size === 0) this.#emptySince = Date.now()
  }

  /** Returns whether everyone was sent a new view. A bug that shows up in one room must not take down the others. */
  #handle(event: RoomEvent): boolean {
    if (this.#stopped) return false
    try {
      return this.#advance(event)
    } catch (error) {
      console.error(`Room ${this.code} failed on "${event.kind}"`, error)
      return false
    }
  }

  #advance(event: RoomEvent): boolean {
    clearTimeout(this.#timer)
    // The timer can be late: whatever was due comes first, so that a pin can't slip in after its round.
    let changed = false
    for (let due = dueAt(this.#state); due !== null && due <= Date.now(); due = dueAt(this.#state))
      changed = this.#apply({ kind: 'tick' }) || changed
    changed = this.#apply(event) || changed

    const due = dueAt(this.#state)
    if (due !== null) this.#timer = setTimeout(() => this.#handle({ kind: 'tick' }), Math.max(0, due - Date.now()))
    return changed
  }

  #apply(event: RoomEvent): boolean {
    const before = this.#state
    const { state, effects } = reduce(before, event, Date.now())
    this.#state = state
    for (const effect of effects) this.#perform(effect)
    if (state === before) return false
    // Nobody else may know about a pin, and whoever placed it already does.
    if (event.kind === 'message' && event.message.type === 'pin') return false
    this.#broadcast()
    return true
  }

  #perform(effect: Effect): void {
    switch (effect.kind) {
      case 'error':
        this.#browsers.get(effect.key)?.send({ type: 'error', message: effect.message })
        return
      case 'bye': {
        const connection = this.#browsers.get(effect.key)
        this.#forget(effect.key)
        connection?.send({ type: 'bye', reason: effect.reason })
        return
      }
      case 'deal': {
        const deals = this.#deal()
        if (deals.length) this.#apply({ kind: 'dealt', gameId: randomUUID(), deals })
        else this.#browsers.get(effect.key)?.send({ type: 'error', message: 'No questions match these settings.' })
        return
      }
      case 'save':
        attempt('save a game', () => saveGame(this.#deps.db, effect.recap))
        return
    }
  }

  #audience() {
    return {
      settings: this.#state.settings,
      keys: this.#state.members.map(({ key }) => key),
      frameIds: [...this.#deps.frames.keys()],
    }
  }

  #deal(): Deal[] {
    const { db, frames } = this.#deps
    return pickQuestions(db, this.#audience(), this.#state.settings.rounds).flatMap((question) => {
      const frame = frames.get(question.frameId)
      return frame ? { token: randomUUID(), question, frame } : []
    })
  }

  #broadcast(): void {
    if (this.#state.stage.kind === 'lobby') this.#matching = countMatching(this.#deps.db, this.#audience())
    for (const [key, connection] of this.#browsers) this.#sendView(connection, key)
    for (const connection of this.#screens) this.#sendView(connection, null)
  }

  #sendView(connection: Connection, key: KeyHash | null): void {
    if (key !== null) this.#markSeen(key)
    const view = viewFor(this.#state, { code: this.code, key, now: Date.now(), matching: this.#matching })
    connection.send({ type: 'view', view })
  }

  /** Seen means sent: whoever read a question and left shouldn't get it as new, even without waiting for the answer. */
  #markSeen(key: KeyHash): void {
    const { stage } = this.#state
    if (!isRound(stage)) return
    const { token, question } = stage.play.deals[stage.play.index]
    if (this.#shown?.token !== token) this.#shown = { token, to: new Set() }
    if (this.#shown.to.has(key)) return
    this.#shown.to.add(key)
    attempt('mark a question as seen', () => markSeen(this.#deps.db, key, question.id))
  }
}

/** The game goes on when the database can't be written to. */
function attempt(what: string, work: () => void): void {
  try {
    work()
  } catch (error) {
    console.error(`Could not ${what}`, error)
  }
}
