import { countdownDue } from '@mapguessr/shared'
import { heir } from './host.ts'
import { hurry, postponed, reveal, toLobby } from './flow.ts'
import { isRound, type RoomState } from './state.ts'

/** What must hold after every event, whichever event it was. */
export const settle = (state: RoomState, now: number): RoomState =>
  endGuessing(pauseWhenEmpty(appointHost(state), now), now)

function appointHost(state: RoomState): RoomState {
  if (state.hostId === null) {
    const successor = heir(state)
    return successor ? appointHost({ ...state, hostId: successor.id }) : state
  }
  const needsShowrunner =
    state.stage.kind === 'lobby' && state.settings.mode === 'hosted' && state.showrunnerId === null
  return needsShowrunner ? { ...state, showrunnerId: state.hostId } : state
}

/** With nobody connected the round's clock stands still, and with nobody left at all the game is over. */
function pauseWhenEmpty(state: RoomState, now: number): RoomState {
  const { members, stage, pausedAt } = state
  if (stage.kind !== 'lobby' && members.length === 0) return { ...toLobby(state), pausedAt: null }
  if (!isRound(stage)) return state
  const empty = members.every(({ awaySince }) => awaySince !== null)
  if (empty) return pausedAt === null ? { ...state, pausedAt: now } : state
  return pausedAt === null ? state : { ...state, pausedAt: null, stage: postponed(stage, now - pausedAt) }
}

/** Ends the round once nobody present is still guessing, and hurries the last ones. Absent players hold up nobody. */
function endGuessing(state: RoomState, now: number): RoomState {
  const { stage, pausedAt } = state
  if (stage.kind !== 'guess' || pausedAt !== null) return state
  const locked = [...stage.seats.values()].filter(({ lockedAt }) => lockedAt !== null).length
  const guessing = state.members.filter(
    ({ id, awaySince }) => awaySince === null && stage.seats.get(id)?.lockedAt === null,
  ).length
  if (locked > 0 && guessing === 0) return reveal(state, stage, now)
  return countdownDue(locked, locked + guessing) ? hurry(state, stage, now) : state
}
