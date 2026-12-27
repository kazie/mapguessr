import type { PhaseOf, RoomView } from '@mapguessr/shared'
import { joinNames } from './format.ts'

const NAMES_AT_MOST = 3

/** Who the round is waiting for: by name when they are few, `youId` as "you". Absent players hold up nobody. */
export function waitingFor(
  { players, youId }: Pick<RoomView, 'players' | 'youId'>,
  { playingIds, lockedIds }: Pick<PhaseOf<'guess'>, 'playingIds' | 'lockedIds'>,
): string {
  const waiting = players.filter(({ id, connected }) => connected && playingIds.includes(id) && !lockedIds.includes(id))
  if (waiting.length === 0) return 'Everyone has locked in'
  if (waiting.length <= NAMES_AT_MOST) {
    const names = waiting.filter(({ id }) => id !== youId).map(({ name }) => name)
    return `Waiting for ${joinNames(names.length < waiting.length ? [...names, 'you'] : names)}`
  }
  return `${lockedIds.length} of ${lockedIds.length + waiting.length} have locked in`
}
