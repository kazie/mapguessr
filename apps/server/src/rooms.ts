import { randomInt } from 'node:crypto'
import { ROOM_CODE_LENGTH, ROOM_CODE_LETTERS } from '@mapguessr/shared'
import { Room, type RoomDeps } from './room.ts'

const MAX_ROOMS = 500
/** Keeps one address from taking all of them. A whole office can share an address. */
const MAX_ROOMS_PER_ADDRESS = 20
const IDLE_MS = 30 * 60_000
const SWEEP_EVERY_MS = 60_000

const randomLetter = () => ROOM_CODE_LETTERS[randomInt(ROOM_CODE_LETTERS.length)]
const randomCode = () => Array.from({ length: ROOM_CODE_LENGTH }, randomLetter).join('')

export class Rooms {
  readonly #deps: RoomDeps
  readonly #rooms = new Map<string, { room: Room; createdBy: string }>()
  readonly #sweeper = setInterval(() => this.#sweep(), SWEEP_EVERY_MS).unref()

  constructor(deps: RoomDeps) {
    this.#deps = deps
  }

  /** Undefined when the server, or this address, has as many rooms as it may. */
  create(createdBy: string): Room | undefined {
    if (this.#rooms.size >= MAX_ROOMS || this.#countFrom(createdBy) >= MAX_ROOMS_PER_ADDRESS) return undefined
    let code = randomCode()
    while (this.#rooms.has(code)) code = randomCode()
    const room = new Room(code, this.#deps)
    this.#rooms.set(code, { room, createdBy })
    return room
  }

  /** Codes are typed by hand, so lower case works too. */
  get(code: string): Room | undefined {
    return this.#rooms.get(code.toUpperCase())?.room
  }

  stop(): void {
    clearInterval(this.#sweeper)
    for (const { room } of this.#rooms.values()) room.stop()
  }

  #countFrom(address: string): number {
    return this.#rooms
      .values()
      .filter(({ createdBy }) => createdBy === address)
      .toArray().length
  }

  #sweep(): void {
    for (const [code, { room }] of this.#rooms) {
      if (room.emptySince === null || Date.now() - room.emptySince < IDLE_MS) continue
      room.close()
      this.#rooms.delete(code)
    }
  }
}
