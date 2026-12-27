import {
  decayKm,
  NO_POINTS,
  placeAmong,
  scoreGuess,
  toRevealed,
  type Ranked,
  type Recap,
  type RoundResult,
} from '@mapguessr/shared'
import type { GuessStage, Member, Play, RoomState } from './state.ts'

export const isDouble = ({ settings }: RoomState, { index, deals }: Play): boolean =>
  settings.doubleFinal && index === deals.length - 1

/**
 * Scores everyone who played the round: furthest first, players without a pin before them. Someone who is away and
 * placed nothing didn't play it, so a person who left the party isn't listed for the rest of the game.
 */
export function scoreRound(state: RoomState, { play, startedAt, seats }: GuessStage): RoundResult[] {
  const { question, frame } = play.deals[play.index]
  const multiplier = isDouble(state, play) ? 2 : 1
  const guessMs = state.settings.guessSec * 1000

  const results = state.members.flatMap(({ id, awaySince }): RoundResult[] => {
    const seat = seats.get(id)
    if (!seat) return []
    const { pin, lockedAt } = seat
    if (!pin)
      return awaySince === null
        ? [{ playerId: id, pin: null, distanceKm: null, points: { ...NO_POINTS, multiplier } }]
        : []
    const timeLeft = lockedAt === null ? 0 : 1 - (lockedAt - startedAt) / guessMs
    const score = scoreGuess({
      guess: pin,
      place: question.place,
      decayKm: decayKm(frame),
      timeLeft: state.settings.speedBonus ? timeLeft : null,
      circle: pin.circle,
      multiplier,
    })
    return [{ playerId: id, pin, ...score }]
  })
  return results.sort((a, b) => (b.distanceKm ?? Number.MAX_VALUE) - (a.distanceKm ?? Number.MAX_VALUE))
}

/** Everyone who played at least one round, equal scores sharing a place. */
export function rank(members: readonly Member[], play: Play): Ranked[] {
  const played = new Set(play.results.flat().map(({ playerId }) => playerId))
  const ranked = members.filter(({ id }) => played.has(id)).sort((a, b) => b.score - a.score)
  const scores = ranked.map(({ score }) => score)
  return ranked.map(({ id, name, color, score }) => ({ id, name, color, score, place: placeAmong(score, scores) }))
}

export function recapOf(state: RoomState, play: Play, players: Ranked[], now: number): Recap {
  return {
    id: play.gameId,
    finishedAt: new Date(now).toISOString(),
    players,
    rounds: play.deals.map(({ question, frame }, index) => ({
      question: toRevealed(question),
      frame,
      double: isDouble(state, { ...play, index }),
      results: [...play.results[index]],
    })),
  }
}
