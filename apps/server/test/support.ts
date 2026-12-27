import {
  DEFAULT_SETTINGS,
  type PhaseOf,
  type RoomMessage,
  type Frame,
  type Phase,
  type Question,
  type Recap,
  type RoomView,
  type Settings,
} from '@mapguessr/shared'
import { dueAt, reduce } from '../src/game.ts'
import { hashKey } from '../src/keys.ts'
import { createState, type Effect, type RoomEvent } from '../src/state.ts'
import { viewFor } from '../src/view.ts'

export const FRAME: Frame = { id: 'testland', name: 'Testland', level: 'country', bbox: [0, 0, 10, 10] }
export const FRAMES = new Map([[FRAME.id, FRAME]])

/** The place is in the middle of Testland, unless a test says otherwise. */
export const makeQuestion = (id: string, change: Partial<Question> = {}): Question => ({
  id,
  question: `Where is the thing number ${id}?`,
  category: 'odd',
  region: 'africa',
  difficulty: 'normal',
  tone: 'light',
  frameId: FRAME.id,
  place: { qid: 'Q1', label: `Place of ${id}`, lat: 5, lon: 5, radiusKm: 0 },
  explanation: `Explanation of ${id}`,
  sources: [
    {
      url: 'https://example.org/',
      title: 'A page',
      publisher: 'A site',
      quote: `Quote of ${id}`,
      accessed: '2026-01-01',
    },
  ],
  verification: { verifiedAt: '2026-01-01T00:00:00Z', notes: '' },
  ...change,
})

export const secretOf = (name: string): string => name.padEnd(32, '_')
export const keyOf = (name: string) => hashKey(secretOf(name))

export const SPOT = { lat: 5, lon: 5 }
/** One degree of latitude is about 111 km. */
export const north = (degrees: number) => ({ lat: 5 + degrees, lon: 5 })

/** A room without sockets, timers or a database, where time only passes when the test says so. */
export class Table {
  now = 1_000_000
  effects: Effect[] = []
  #state = createState(1)
  readonly #questions: number

  constructor(names: string[], settings: Partial<Settings> = {}, questions = 3) {
    this.#questions = questions
    for (const name of names) this.join(name)
    this.send(names[0], { type: 'settings', settings: { ...DEFAULT_SETTINGS, ...settings } })
  }

  join(name: string): void {
    this.#handle({ kind: 'connect', key: keyOf(name) })
    this.send(name, { type: 'join', name })
  }

  send(name: string, message: RoomMessage): void {
    this.#handle({ kind: 'message', key: keyOf(name), message })
  }

  disconnect(name: string): void {
    this.#handle({ kind: 'disconnect', key: keyOf(name) })
  }

  reconnect(name: string): void {
    this.#handle({ kind: 'connect', key: keyOf(name) })
  }

  /** Lets time pass, with everything that happens by itself meanwhile. */
  wait(ms: number): void {
    const until = this.now + ms
    for (let due = dueAt(this.#state); due !== null && due <= until; due = dueAt(this.#state)) {
      this.now = Math.max(this.now, due)
      this.#handle({ kind: 'tick' })
    }
    this.now = until
  }

  start(): void {
    this.send(this.host, { type: 'start' })
  }

  /** Starts a game and lets time pass until the map is open. */
  startGuessing(): void {
    this.start()
    this.openMap()
  }

  openMap(): void {
    const { opensAt } = this.phase('read')
    if (opensAt === null) this.send(this.host, { type: 'open-map' })
    else this.wait(opensAt - this.now)
  }

  pin(name: string, place: { lat: number; lon: number }, circle: 'small' | 'medium' | 'large' | null = null): void {
    this.send(name, { type: 'pin', ...place, circle })
  }

  lock(name: string, place: { lat: number; lon: number }): void {
    this.pin(name, place)
    this.send(name, { type: 'lock' })
  }

  /** Waits for the reveal's animation and lets the host move on. */
  next(): void {
    this.wait(20_000)
    this.send(this.host, { type: 'next' })
  }

  view(name: string | null = null): RoomView {
    const matching = { unseen: 0, total: 0 }
    return viewFor(this.#state, { code: 'TEST', key: name === null ? null : keyOf(name), now: this.now, matching })
  }

  phase<K extends Phase['kind']>(kind: K, name: string | null = null): PhaseOf<K> {
    const { phase } = this.view(name)
    if (!isPhase(phase, kind)) throw new Error(`Expected the phase ${kind}, but it is ${phase.kind}`)
    return phase
  }

  get kind(): Phase['kind'] {
    return this.view().phase.kind
  }

  /** The name of who has the controls. */
  get host(): string {
    const { hostId, players } = this.view()
    const host = players.find(({ id }) => id === hostId)
    if (!host) throw new Error('Nobody hosts')
    return host.name
  }

  idOf(name: string): string {
    const id = this.view(name).youId
    if (id === null) throw new Error(`${name} has not joined`)
    return id
  }

  scoreOf(name: string): number | undefined {
    return this.view().players.find((player) => player.name === name)?.score
  }

  get recap(): Recap | undefined {
    return this.effects.flatMap((effect) => (effect.kind === 'save' ? effect.recap : []))[0]
  }

  #handle(event: RoomEvent): void {
    const { state, effects } = reduce(this.#state, event, this.now)
    this.#state = state
    this.effects.push(...effects)
    if (effects.some(({ kind }) => kind === 'deal')) {
      const count = Math.min(this.#questions, state.settings.rounds)
      const deals = Array.from({ length: count }, (_, i) => ({
        token: `token-${i}`,
        question: makeQuestion(`q${i}`),
        frame: FRAME,
      }))
      this.#handle({ kind: 'dealt', gameId: 'game-1', deals })
    }
  }
}

function isPhase<K extends Phase['kind']>(phase: Phase, kind: K): phase is PhaseOf<K> {
  return phase.kind === kind
}
