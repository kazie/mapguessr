import type { LatLon } from './geo.ts'
import type { PublicQuestion, RevealedQuestion } from './question.ts'
import type { ClientMessage, Frame, Settings } from './schemas.ts'
import type { Circle, Points } from './scoring.ts'

/**
 * Clients open `/ws?room=CODE` and say `hello` first. After that the server sends each client its whole view on every
 * change, except for its own pin; clients keep no other game state of their own.
 */

/** No I or O, which look like digits. */
export const ROOM_CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
export const ROOM_CODE_LENGTH = 4
export const ROOM_CODE_RE = new RegExp(`^[${ROOM_CODE_LETTERS}]{${ROOM_CODE_LENGTH}}$`)
export const NAME_MAX = 24
export const MAX_PLAYERS = 30
/** A browser's secret: never sent to other players. It marks which questions this browser has seen. */
export const KEY_RE = /^[A-Za-z0-9_-]{32,128}$/
/** The length of a player's report about a question. */
export const DISPUTE_MIN = 3
export const DISPUTE_MAX = 500

/** What a client may say once it has said hello. */
export type RoomMessage = Exclude<ClientMessage, { type: 'hello' }>

export interface PlayerView {
  id: string
  name: string
  /** False for a hosted game's host, who runs the show and has no score. */
  plays: boolean
  connected: boolean
  score: number
  /** An index into the client's pin colours, unique in the room while they last. */
  color: number
}

export interface Pin extends LatLon {
  circle: Circle | null
}

export interface RoundInfo {
  /** From 0. */
  index: number
  count: number
  double: boolean
}

export interface RoundResult {
  playerId: string
  /** Null when no pin was placed. */
  pin: Pin | null
  distanceKm: number | null
  points: Points
}

/** How many questions fit the settings, and how many of those are new to everyone in the room. */
export interface MatchingQuestions {
  unseen: number
  total: number
}

/** A line of the final ranking. */
export interface Ranked {
  id: string
  name: string
  color: number
  score: number
  place: number
}

/** All times are server times in ms; compare them with `RoomView.now`. */
export type Phase =
  | { kind: 'lobby'; matching: MatchingQuestions }
  /** `opensAt` is null when the host opens the map. */
  | { kind: 'read'; round: RoundInfo; question: PublicQuestion; startedAt: number; opensAt: number | null }
  | {
      kind: 'guess'
      round: RoundInfo
      question: PublicQuestion
      frame: Frame
      startedAt: number
      deadline: number
      /** The final countdown runs. */
      hurry: boolean
      /** Everyone with a seat this round, connected or not. Late joiners play from the next one. */
      playingIds: string[]
      lockedIds: string[]
      yourPin: Pin | null
    }
  | {
      kind: 'reveal'
      round: RoundInfo
      question: RevealedQuestion
      frame: Frame
      startedAt: number
      /** Furthest first, players without a pin before them. */
      results: RoundResult[]
      /** Null: wait for the host. */
      nextAt: number | null
    }
  | { kind: 'final'; gameId: string; ranking: Ranked[] }

export type PhaseOf<K extends Phase['kind']> = Extract<Phase, { kind: K }>

export interface RoomView {
  code: string
  now: number
  /** The round's clock stands still at `now`, because every player is away. Only a screen can see this. */
  paused: boolean
  /** Null for screens, and until you have joined. */
  youId: string | null
  /** Who may use the controls. In a battle this is one of the players. */
  hostId: string | null
  settings: Settings
  /** Everyone who joined. */
  players: PlayerView[]
  phase: Phase
}

/** The server says something at least this often. A client that hears nothing for much longer has a dead connection. */
export const ALIVE_EVERY_MS = 10_000

export type ServerMessage =
  | { type: 'view'; view: RoomView }
  | { type: 'alive' }
  | { type: 'error'; message: string }
  /** The connection is about to close for good: don't reconnect. */
  | { type: 'bye'; reason: 'no-room' | 'kicked' | 'full' | 'replaced' }

/** `GET /api/games/:id`: a finished game, answers included. */
export interface Recap {
  id: string
  finishedAt: string
  players: Ranked[]
  rounds: { question: RevealedQuestion; frame: Frame; double: boolean; results: RoundResult[] }[]
}
