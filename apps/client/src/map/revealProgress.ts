import { clamp, revealTimeline } from '@mapguessr/shared'
import { easeInOut } from './easing.ts'

/** After the true place has landed, before the lines set off. */
const LINES_DELAY_MS = 450
const LINES_MS = 1500
/** From the start of a pin's fall until it hits the map. */
export const PIN_FALL_MS = 520

/**
 * How far the map's animation has come. Screens show nothing earlier than the map does:
 * `pins` names who has landed, `truth` the place, `points` the distances and scores, `done` everything.
 */
const REVEAL_STAGES = ['travel', 'pins', 'truth', 'points', 'done'] as const
export type RevealStage = (typeof REVEAL_STAGES)[number]

export const hasReached = (stage: RevealStage, target: RevealStage): boolean =>
  REVEAL_STAGES.indexOf(stage) >= REVEAL_STAGES.indexOf(target)

export interface RevealProgress {
  stage: RevealStage
  /** Pins that have begun to fall: this many of the first ones. */
  dropped: number
  /** Pins that have hit the map. */
  landed: number
  /** How far the lines have grown from the pins to the true place, 0 to 1. */
  lines: number
}

/** What a reveal with this many pins shows, `elapsedMs` after it began. */
export function revealProgress(elapsedMs: number, pins: number): RevealProgress {
  const timeline = revealTimeline(pins)
  const { pinsAt, pinEach, truthAt } = timeline
  const begunBy = (moment: number) => (pins ? clamp(Math.floor((moment - pinsAt) / pinEach) + 1, 0, pins) : 0)
  return {
    stage: stageAt(elapsedMs, timeline),
    dropped: begunBy(elapsedMs),
    landed: begunBy(elapsedMs - PIN_FALL_MS),
    lines: easeInOut(clamp((elapsedMs - truthAt - LINES_DELAY_MS) / LINES_MS, 0, 1)),
  }
}

type Timeline = ReturnType<typeof revealTimeline>
function stageAt(elapsedMs: number, { pinsAt, truthAt, pointsAt, end }: Timeline): RevealStage {
  if (elapsedMs >= end) return 'done'
  if (elapsedMs >= pointsAt) return 'points'
  if (elapsedMs >= truthAt) return 'truth'
  return elapsedMs >= pinsAt ? 'pins' : 'travel'
}
