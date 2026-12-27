import {
  toPublic,
  toRevealed,
  type MatchingQuestions,
  type Phase,
  type PlayerView,
  type PublicQuestion,
  type RoomView,
  type RoundInfo,
} from '@mapguessr/shared'
import type { KeyHash } from './keys.ts'
import { isDouble } from './results.ts'
import { memberByKey, type Deal, type Member, type RoomState } from './state.ts'

export interface Viewer {
  code: string
  /** Null for a screen. */
  key: KeyHash | null
  now: number
  /** Shown in the lobby. */
  matching: MatchingQuestions
}

/** All that one client may know right now. This is the only way from a room's state to a client. */
export function viewFor(state: RoomState, { code, key, now, matching }: Viewer): RoomView {
  const you = key === null ? undefined : memberByKey(state, key)
  return {
    code,
    now: state.pausedAt ?? now,
    paused: state.pausedAt !== null,
    youId: you?.id ?? null,
    hostId: state.hostId,
    settings: state.settings,
    players: state.members.map((member) => playerView(member, member.id !== state.showrunnerId)),
    phase: phaseFor(state, you, matching),
  }
}

const playerView = ({ id, name, awaySince, score, color }: Member, plays: boolean): PlayerView => ({
  id,
  name,
  plays,
  connected: awaySince === null,
  score,
  color,
})

function phaseFor(state: RoomState, you: Member | undefined, matching: Viewer['matching']): Phase {
  const { stage } = state
  if (stage.kind === 'lobby') return { kind: 'lobby', matching }
  if (stage.kind === 'final') return { kind: 'final', gameId: stage.gameId, ranking: [...stage.ranking] }

  const { play } = stage
  const deal = play.deals[play.index]
  const round: RoundInfo = { index: play.index, count: play.deals.length, double: isDouble(state, play) }
  switch (stage.kind) {
    case 'read':
      return { kind: 'read', round, question: unrevealed(deal), startedAt: stage.startedAt, opensAt: stage.opensAt }
    case 'guess':
      return {
        kind: 'guess',
        round,
        question: unrevealed(deal),
        frame: deal.frame,
        startedAt: stage.startedAt,
        deadline: stage.deadline,
        hurry: stage.hurry,
        playingIds: [...stage.seats.keys()],
        lockedIds: [...stage.seats].flatMap(([id, { lockedAt }]) => (lockedAt === null ? [] : id)),
        yourPin: (you && stage.seats.get(you.id)?.pin) ?? null,
      }
    case 'reveal':
      return {
        kind: 'reveal',
        round,
        question: toRevealed(deal.question),
        frame: deal.frame,
        startedAt: stage.startedAt,
        results: [...play.results[play.index]],
        nextAt: stage.nextAt,
      }
  }
}

const unrevealed = ({ token, question }: Deal): PublicQuestion => ({ ...toPublic(question), id: token })
