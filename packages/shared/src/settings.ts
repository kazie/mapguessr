import type { Region } from './question.ts'
import type { Settings } from './schemas.ts'

export const ROUND_OPTIONS = [5, 10, 15] as const
export const GUESS_SECONDS = [30, 45, 60, 90] as const
export const BREAK_SECONDS = [15, 30, 60] as const

/** `battle`: everyone plays. `hosted`: the host runs the show without playing. */
export const MODES = ['battle', 'hosted'] as const

export const REGION_CHOICES = ['mix', 'world', 'europe', 'nordics'] as const
export type RegionChoice = (typeof REGION_CHOICES)[number]

/**
 * How often each region should come up. A region without matching questions is left out and the rest share its part.
 * `world` is even on purpose, so that it isn't all Europe and North America.
 */
export const REGION_WEIGHTS: Record<RegionChoice, Partial<Record<Region, number>>> = {
  mix: { nordics: 20, europe: 26, 'north-america': 14, asia: 14, africa: 9, 'south-america': 8, oceania: 5, oceans: 4 },
  world: { nordics: 1, europe: 1, 'north-america': 1, asia: 1, africa: 1, 'south-america': 1, oceania: 1, oceans: 1 },
  europe: { europe: 3, nordics: 1 },
  nordics: { nordics: 1 },
}

export const DEFAULT_SETTINGS: Settings = {
  mode: 'battle',
  rounds: 10,
  guessSec: 45,
  breakSec: 30,
  region: 'mix',
  darkestTone: 'dark-history',
  difficulty: 'any',
  doubleFinal: true,
  speedBonus: false,
  circles: false,
  globe: true,
}
