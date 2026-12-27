import { MAX_PLAYERS, type Pin, type RoomMessage, type Settings } from '@mapguessr/shared'
import { hurry, moveOn, openMap, readStage, reveal, stageEndsAt, toLobby } from './flow.ts'
import { handoverAt, heir } from './host.ts'
import type { KeyHash } from './keys.ts'
import { settle } from './settle.ts'
import {
  isRound,
  memberByKey,
  playersOf,
  type Deal,
  type Member,
  type Outcome,
  type RoomEvent,
  type RoomState,
  type Stage,
} from './state.ts'

/** How long a kicked browser stays out. */
export const KICK_MS = 5 * 60_000

type Message<T extends RoomMessage['type']> = Extract<RoomMessage, { type: T }>

/**
 * The rules of a room. Pure: the caller keeps the state, carries out the effects, and sends a `tick` when `dueAt` has
 * passed. Late or repeated messages are normal on a network, so one that doesn't fit the stage changes nothing.
 */
export function reduce(state: RoomState, event: RoomEvent, now: number): Outcome {
  const { state: next, effects } = apply(state, event, now)
  return { state: settle(next, now), effects }
}

/** When the next `tick` is needed. */
export function dueAt(state: RoomState): number | null {
  if (state.pausedAt !== null) return null
  const times = [stageEndsAt(state.stage), handoverAt(state)].filter((at) => at !== null)
  return times.length ? Math.min(...times) : null
}

/** Why someone who isn't a member may not enter, if so. */
export function refusal({ members, kicked }: RoomState, key: KeyHash, now: number): 'kicked' | 'full' | null {
  if (now < (kicked.get(key) ?? 0)) return 'kicked'
  return members.length >= MAX_PLAYERS ? 'full' : null
}

function apply(state: RoomState, event: RoomEvent, now: number): Outcome {
  switch (event.kind) {
    case 'tick':
      return tick(state, now)
    case 'connect':
      return quietly(connect(state, event.key))
    case 'disconnect':
      return quietly(updateMember(state, event.key, { awaySince: now }))
    case 'message':
      return receive(state, event.key, event.message, now)
    case 'dealt':
      return dealt(state, event.gameId, event.deals, now)
  }
}

const quietly = (state: RoomState): Outcome => ({ state, effects: [] })
const refuse = (state: RoomState, key: KeyHash, message: string): Outcome => ({
  state,
  effects: [{ kind: 'error', key, message }],
})

function updateMember(state: RoomState, key: KeyHash, change: Partial<Member>): RoomState {
  if (!memberByKey(state, key)) return state
  return { ...state, members: state.members.map((member) => (member.key === key ? { ...member, ...change } : member)) }
}

function connect(state: RoomState, key: KeyHash): RoomState {
  const member = memberByKey(state, key)
  if (!member) return state
  const returned = updateMember(state, key, { awaySince: null })
  return member.id === state.showrunnerId ? { ...returned, hostId: member.id } : returned
}

function tick(state: RoomState, now: number): Outcome {
  const handover = handoverAt(state)
  const led = handover !== null && now >= handover ? { ...state, hostId: heir(state)?.id ?? null } : state
  const { stage } = led
  const endsAt = stageEndsAt(stage)
  if (endsAt === null || now < endsAt) return quietly(led)
  switch (stage.kind) {
    case 'read':
      return quietly(openMap(led, stage.play, now))
    case 'guess':
      return quietly(reveal(led, stage, now))
    case 'reveal':
      return moveOn(led, stage, now)
    default:
      return quietly(led)
  }
}

function receive(state: RoomState, key: KeyHash, message: RoomMessage, now: number): Outcome {
  if (message.type === 'join') return join(state, key, message.name)
  const member = memberByKey(state, key)
  if (!member) return refuse(state, key, 'Join the game first.')

  const { stage } = state
  switch (message.type) {
    case 'leave':
      return quietly(removeMember(state, member))
    case 'pin':
      return placePin(state, member, message)
    case 'lock':
      return quietly(lockPin(state, member, now))
  }

  if (member.id !== state.hostId) return refuse(state, key, 'Only the host can do that.')
  switch (message.type) {
    case 'settings':
      return quietly(stage.kind === 'lobby' ? changeSettings(state, message.settings) : state)
    case 'kick':
      return kick(state, member, message.playerId, now)
    case 'start':
      return start(state, key)
    case 'open-map':
      return quietly(stage.kind === 'read' && stage.opensAt === null ? openMap(state, stage.play, now) : state)
    case 'hurry':
      return quietly(stage.kind === 'guess' && state.settings.mode === 'hosted' ? hurry(state, stage, now) : state)
    case 'next':
      return stage.kind === 'reveal' && now >= stage.endsAt ? moveOn(state, stage, now) : quietly(state)
    case 'to-lobby':
      return quietly(stage.kind === 'lobby' ? state : toLobby(state))
  }
}

function join(state: RoomState, key: KeyHash, name: string): Outcome {
  if (memberByKey(state, key)) return quietly(state.stage.kind === 'lobby' ? updateMember(state, key, { name }) : state)
  if (state.members.length >= MAX_PLAYERS) return { state, effects: [{ kind: 'bye', key, reason: 'full' }] }
  const taken = new Set(state.members.map(({ color }) => color))
  let color = 0
  while (taken.has(color)) color++
  const joins = state.joins + 1
  const member: Member = { id: `p${joins}`, key, name, color, score: 0, awaySince: null }
  return quietly({ ...state, joins, members: [...state.members, member] })
}

/** Their pins and results go with them: every result in the room belongs to one of its members. */
function removeMember(state: RoomState, { id }: Member): RoomState {
  return {
    ...state,
    members: state.members.filter((member) => member.id !== id),
    hostId: state.hostId === id ? null : state.hostId,
    showrunnerId: state.showrunnerId === id ? null : state.showrunnerId,
    stage: withoutPlayer(state.stage, id),
  }
}

function withoutPlayer(stage: Stage, id: string): Stage {
  if (!isRound(stage)) return stage
  const results = stage.play.results.map((round) => round.filter(({ playerId }) => playerId !== id))
  const play = { ...stage.play, results }
  if (stage.kind !== 'guess') return { ...stage, play }
  return { ...stage, play, seats: new Map([...stage.seats].filter(([playerId]) => playerId !== id)) }
}

/** A showrunner who is away can't be thrown out by their stand-in, who may switch to a battle instead. */
function kick(state: RoomState, host: Member, playerId: string, now: number): Outcome {
  const target = state.members.find(({ id }) => id === playerId)
  if (!target || target.id === host.id || target.id === state.showrunnerId) return quietly(state)
  const kicked = new Map(state.kicked).set(target.key, now + KICK_MS)
  return {
    state: { ...removeMember(state, target), kicked },
    effects: [{ kind: 'bye', key: target.key, reason: 'kicked' }],
  }
}

/** A stand-in who switches to a battle takes the room over for good: nobody runs a show any more. */
function changeSettings(state: RoomState, change: Partial<Settings>): RoomState {
  const settings = { ...state.settings, ...change }
  return { ...state, settings, showrunnerId: settings.mode === 'battle' ? null : state.showrunnerId }
}

function placePin(state: RoomState, { id, key }: Member, { lat, lon, circle }: Message<'pin'>): Outcome {
  const { stage, settings } = state
  if (stage.kind !== 'guess') return quietly(state)
  const seat = stage.seats.get(id)
  if (!seat)
    return refuse(
      state,
      key,
      id === state.showrunnerId ? 'The host doesn’t guess.' : 'You play from the next question.',
    )
  if (seat.lockedAt !== null) return quietly(state)
  const pin: Pin = { lat, lon, circle: settings.circles ? circle : null }
  return quietly({ ...state, stage: { ...stage, seats: new Map(stage.seats).set(id, { pin, lockedAt: null }) } })
}

function lockPin(state: RoomState, { id }: Member, now: number): RoomState {
  const { stage } = state
  if (stage.kind !== 'guess') return state
  const seat = stage.seats.get(id)
  if (!seat?.pin || seat.lockedAt !== null) return state
  return { ...state, stage: { ...stage, seats: new Map(stage.seats).set(id, { ...seat, lockedAt: now }) } }
}

function start(state: RoomState, key: KeyHash): Outcome {
  if (state.stage.kind !== 'lobby') return quietly(state)
  if (!playersOf(state).some(({ awaySince }) => awaySince === null))
    return refuse(state, key, 'Wait for someone to play: the host only runs the show.')
  return { state, effects: [{ kind: 'deal', key }] }
}

function dealt(state: RoomState, gameId: string, deals: readonly Deal[], now: number): Outcome {
  if (state.stage.kind !== 'lobby') return quietly(state)
  return quietly({ ...state, stage: readStage(state, { gameId, deals, index: 0, results: [] }, now) })
}
