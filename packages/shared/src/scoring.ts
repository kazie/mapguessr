import { greatCircleKm, type LatLon } from './geo.ts'
import { clamp } from './math.ts'
import type { Place } from './schemas.ts'

export const MAX_POINTS = 5000
export const MAX_SPEED_BONUS = 500

export const CIRCLES = ['small', 'medium', 'large'] as const
export type Circle = (typeof CIRCLES)[number]
/** `radius` is a share of the frame's decay distance. */
export const CIRCLE_RULES = {
  small: { radius: 0.25, bonus: 1000 },
  medium: { radius: 0.75, bonus: 500 },
  large: { radius: 1.5, bonus: 200 },
} as const satisfies Record<Circle, { radius: number; bonus: number }>

export const circleRadiusKm = (circle: Circle, decayKm: number): number => CIRCLE_RULES[circle].radius * decayKm

export interface Points {
  base: number
  speed: number
  circle: number
  /** 2 in a double final. */
  multiplier: 1 | 2
  total: number
}

export const NO_POINTS: Points = { base: 0, speed: 0, circle: 0, multiplier: 1, total: 0 }

export interface ScoreInput {
  guess: LatLon
  place: Place
  decayKm: number
  /** Share of the answer time left when the pin was locked, 0 to 1; null when the speed bonus is off. */
  timeLeft: number | null
  /** Null when circles are off or the player drew none. */
  circle: Circle | null
  multiplier: 1 | 2
}

export function scoreGuess({ guess, place, decayKm, timeLeft, circle, multiplier }: ScoreInput): {
  distanceKm: number
  points: Points
} {
  const distanceKm = Math.max(0, greatCircleKm(guess, place) - place.radiusKm)
  const share = Math.exp(-distanceKm / decayKm)
  const base = Math.round(MAX_POINTS * share)
  const speed = timeLeft === null ? 0 : Math.round(MAX_SPEED_BONUS * clamp(timeLeft, 0, 1) * share)
  const circleBonus = circle && distanceKm <= circleRadiusKm(circle, decayKm) ? CIRCLE_RULES[circle].bonus : 0
  return {
    distanceKm,
    points: { base, speed, circle: circleBonus, multiplier, total: (base + speed + circleBonus) * multiplier },
  }
}

/** The place a score earns among all scores, from 1. Equal scores share a place, and the next one is skipped. */
export const placeAmong = (score: number, all: readonly number[]): number =>
  1 + all.filter((other) => other > score).length
