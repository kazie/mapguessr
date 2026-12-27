import { clamp, FINAL_COUNTDOWN_MS, revealTimeline } from '@mapguessr/shared'
import { rank, recapOf, scoreRound } from './results.ts'
import {
  playersOf,
  type GuessStage,
  type Outcome,
  type Play,
  type RevealStage,
  type RoomState,
  type RoundStage,
  type Stage,
} from './state.ts'

/** A pin sent just before the deadline still counts when it arrives this much later. */
export const NETWORK_GRACE_MS = 700

/** Time to read the question before the map opens. */
export const readMs = (question: string): number => clamp(1500 + question.length * 50, 4000, 9000)

export function readStage({ settings, waitScale }: RoomState, play: Play, now: number): Stage {
  const { question } = play.deals[play.index].question
  const opensAt = settings.mode === 'hosted' ? null : now + readMs(question) * waitScale
  return { kind: 'read', play, startedAt: now, opensAt }
}

export function openMap(state: RoomState, play: Play, now: number): RoomState {
  const seats = new Map(playersOf(state).map(({ id }) => [id, { pin: null, lockedAt: null }]))
  const deadline = now + state.settings.guessSec * 1000
  return { ...state, stage: { kind: 'guess', play, startedAt: now, deadline, hurry: false, seats } }
}

/** Starts the final countdown, once. */
export function hurry(state: RoomState, stage: GuessStage, now: number): RoomState {
  if (stage.hurry) return state
  return { ...state, stage: { ...stage, hurry: true, deadline: Math.min(stage.deadline, now + FINAL_COUNTDOWN_MS) } }
}

export function reveal(state: RoomState, stage: GuessStage, now: number): RoomState {
  const { mode, breakSec } = state.settings
  const results = scoreRound(state, stage)
  const earned = new Map(results.map(({ playerId, points }) => [playerId, points.total]))
  const endsAt = now + revealTimeline(results.filter(({ pin }) => pin).length).end * state.waitScale
  return {
    ...state,
    members: state.members.map((member) => ({ ...member, score: member.score + (earned.get(member.id) ?? 0) })),
    stage: {
      kind: 'reveal',
      play: { ...stage.play, results: [...stage.play.results, results] },
      startedAt: now,
      endsAt,
      nextAt: mode === 'hosted' || breakSec === null ? null : endsAt + breakSec * 1000 * state.waitScale,
    },
  }
}

/** From a reveal to the next question, or to the final screen. */
export function moveOn(state: RoomState, { play }: RevealStage, now: number): Outcome {
  const index = play.index + 1
  if (index < play.deals.length)
    return { state: { ...state, stage: readStage(state, { ...play, index }, now) }, effects: [] }
  const ranking = rank(state.members, play)
  return {
    state: { ...state, stage: { kind: 'final', gameId: play.gameId, ranking } },
    effects: [{ kind: 'save', recap: recapOf(state, play, ranking, now) }],
  }
}

export const toLobby = (state: RoomState): RoomState => ({
  ...state,
  members: state.members.map((member) => ({ ...member, score: 0 })),
  stage: { kind: 'lobby' },
})

/** When the stage ends without anyone doing anything, if it does. */
export function stageEndsAt(stage: Stage): number | null {
  switch (stage.kind) {
    case 'read':
      return stage.opensAt
    case 'guess':
      return stage.deadline + NETWORK_GRACE_MS
    case 'reveal':
      return stage.nextAt
    default:
      return null
  }
}

/** The same stage with all its times moved: the round's clock stood still for `ms`. */
export function postponed(stage: RoundStage, ms: number): RoundStage {
  const later = (at: number | null) => (at === null ? null : at + ms)
  switch (stage.kind) {
    case 'read':
      return { ...stage, startedAt: stage.startedAt + ms, opensAt: later(stage.opensAt) }
    case 'guess':
      return {
        ...stage,
        startedAt: stage.startedAt + ms,
        deadline: stage.deadline + ms,
        seats: new Map([...stage.seats].map(([id, seat]) => [id, { ...seat, lockedAt: later(seat.lockedAt) }])),
      }
    case 'reveal':
      return {
        ...stage,
        startedAt: stage.startedAt + ms,
        endsAt: stage.endsAt + ms,
        nextAt: later(stage.nextAt),
      }
  }
}
