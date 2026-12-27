import { placeAmong, type PlayerView, type RoundResult } from '@mapguessr/shared'

export interface Rank {
  score: number
  /** From 1. Equal scores share a place. */
  place: number
}

export interface Standing {
  player: PlayerView
  /** Undefined for someone who sat this round out. */
  result: RoundResult | undefined
  before: Rank
  after: Rank
  /** Places gained in this round, negative for places lost. Zero after the first round, when all come from the same place. */
  climbed: number
}

/**
 * The ranking before and after a round. `players` hold the scores after it, so the ones before follow from the round's
 * points.
 */
export function standings(players: readonly PlayerView[], results: readonly RoundResult[]): Standing[] {
  const resultOf = new Map(results.map((result) => [result.playerId, result]))
  const scored = players.map((player) => {
    const result = resultOf.get(player.id)
    return { player, result, before: player.score - (result?.points.total ?? 0), after: player.score }
  })
  const scoresBefore = scored.map(({ before }) => before)
  const scoresAfter = scored.map(({ after }) => after)
  const isFirstRound = scoresBefore.every((score) => score === 0)
  return scored.map((entry) => {
    const before = { score: entry.before, place: placeAmong(entry.before, scoresBefore) }
    const after = { score: entry.after, place: placeAmong(entry.after, scoresAfter) }
    return { ...entry, before, after, climbed: isFirstRound ? 0 : before.place - after.place }
  })
}

export const byRank = (all: readonly Standing[], when: 'before' | 'after'): Standing[] =>
  [...all].sort((a, b) => a[when].place - b[when].place)
