/** Once most have locked in, the rest get this long. */
export const FINAL_COUNTDOWN_MS = 10_000

/** More than half have locked in, or everyone but one. Alone, nobody is waiting for you. */
export function countdownDue(locked: number, playing: number): boolean {
  return playing > 1 && (locked > playing / 2 || locked === playing - 1)
}

const REVEAL = { travel: 2500, pinEach: 900, pinsMax: 9000, truth: 2500, points: 2500 } as const

/**
 * When each part of the reveal starts, in ms from its beginning: the map moves, pins drop from furthest to closest,
 * the true place lands and lines grow to it, then points count up. The server uses `end` to know when it may move on.
 */
export function revealTimeline(pins: number) {
  const pinEach = pins ? Math.min(REVEAL.pinEach, REVEAL.pinsMax / pins) : 0
  const pinsAt = REVEAL.travel
  const truthAt = pinsAt + pins * pinEach
  const pointsAt = truthAt + REVEAL.truth
  return { pinsAt, pinEach, truthAt, pointsAt, end: pointsAt + REVEAL.points }
}
