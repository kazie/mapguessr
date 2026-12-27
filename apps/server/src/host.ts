import type { Member, RoomState } from './state.ts'

/** How long the controls stay with a host who lost their connection. */
export const HANDOVER_MS = 15_000

/** Who takes over from an absent host: whoever has been here longest. */
export const heir = ({ members, hostId }: RoomState): Member | undefined =>
  members.find(({ id, awaySince }) => awaySince === null && id !== hostId)

/** When someone else gets the controls, unless the host returns first. */
export function handoverAt(state: RoomState): number | null {
  const awaySince = state.members.find(({ id }) => id === state.hostId)?.awaySince ?? null
  return awaySince !== null && heir(state) ? awaySince + HANDOVER_MS : null
}
