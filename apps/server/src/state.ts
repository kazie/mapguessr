import {
  DEFAULT_SETTINGS,
  type Frame,
  type Pin,
  type Question,
  type Ranked,
  type Recap,
  type RoomMessage,
  type RoundResult,
  type Settings,
} from '@mapguessr/shared'
import type { KeyHash } from './keys.ts'

/** Someone who joined, whether they play or run the show. */
export interface Member {
  id: string
  key: KeyHash
  name: string
  color: number
  score: number
  /** Null while connected. */
  awaySince: number | null
}

export interface Deal {
  /** Stands in for the question's id until the reveal, because an id can give the place away. */
  token: string
  question: Question
  frame: Frame
}

export interface Play {
  gameId: string
  deals: readonly Deal[]
  index: number
  /** One entry per revealed round. */
  results: readonly (readonly RoundResult[])[]
}

export interface Seat {
  pin: Pin | null
  lockedAt: number | null
}

interface ReadStage {
  kind: 'read'
  play: Play
  startedAt: number
  /** Null: the host opens the map. */
  opensAt: number | null
}
export interface GuessStage {
  kind: 'guess'
  play: Play
  startedAt: number
  deadline: number
  hurry: boolean
  /** Who plays this round, by member id. Whoever joins after the map opened waits for the next one. */
  seats: ReadonlyMap<string, Seat>
}
export interface RevealStage {
  kind: 'reveal'
  play: Play
  startedAt: number
  /** When the animation is over and the host may move on. */
  endsAt: number
  /** Null: wait for the host. */
  nextAt: number | null
}
export type RoundStage = ReadStage | GuessStage | RevealStage
export type Stage = { kind: 'lobby' } | RoundStage | { kind: 'final'; gameId: string; ranking: Ranked[] }

export interface RoomState {
  settings: Settings
  /** In the order they joined. */
  members: readonly Member[]
  /** Who has the controls now. Null only while nobody is there to take them. */
  hostId: string | null
  /**
   * A hosted game's host, who doesn't play. While they are away a player has the controls, and they get them back when
   * they return. Null in a battle, and once they have left a running game for good.
   */
  showrunnerId: string | null
  /** Until when a kicked browser stays out. */
  kicked: ReadonlyMap<KeyHash, number>
  /** For member ids: never reused in a room. */
  joins: number
  /** A round stands still while nobody is connected. */
  pausedAt: number | null
  stage: Stage
  /** Multiplies the waits that nobody needs to act in: reading, the reveal and the break. Below 1 speeds up tests. */
  waitScale: number
}

export type RoomEvent =
  | { kind: 'tick' }
  | { kind: 'connect'; key: KeyHash }
  | { kind: 'disconnect'; key: KeyHash }
  | { kind: 'message'; key: KeyHash; message: RoomMessage }
  /** The answer to a `deal` effect, with at least one question. */
  | { kind: 'dealt'; gameId: string; deals: readonly Deal[] }

export type Effect =
  | { kind: 'error'; key: KeyHash; message: string }
  | { kind: 'bye'; key: KeyHash; reason: 'kicked' | 'full' }
  /** The host started a game: pick the questions. */
  | { kind: 'deal'; key: KeyHash }
  | { kind: 'save'; recap: Recap }

export interface Outcome {
  /** The same object when nothing changed. */
  state: RoomState
  effects: readonly Effect[]
}

export const createState = (waitScale: number): RoomState => ({
  settings: DEFAULT_SETTINGS,
  members: [],
  hostId: null,
  showrunnerId: null,
  kicked: new Map(),
  joins: 0,
  pausedAt: null,
  stage: { kind: 'lobby' },
  waitScale,
})

export const isRound = (stage: Stage): stage is RoundStage => stage.kind !== 'lobby' && stage.kind !== 'final'

export const memberByKey = ({ members }: RoomState, key: KeyHash): Member | undefined =>
  members.find((member) => member.key === key)

export const playersOf = ({ members, showrunnerId }: RoomState): Member[] =>
  members.filter(({ id }) => id !== showrunnerId)
