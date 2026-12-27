import { describe, expect, it } from 'vitest'
import {
  bboxContains,
  countdownDue,
  decayKm,
  greatCircleKm,
  revealTimeline,
  scoreGuess,
  tonesUpTo,
  wrapLon,
  type Place,
  type ScoreInput,
} from '../src/index.ts'

const place: Place = { qid: 'Q1', label: 'Nowhere', lat: 10, lon: 20, radiusKm: 0 }
const at = (over: Partial<ScoreInput>) =>
  scoreGuess({ guess: place, place, decayKm: 100, timeLeft: null, circle: null, multiplier: 1, ...over })
/** One degree of latitude is about 111.2 km. */
const kmNorth = (km: number) => ({ lat: place.lat + km / 111.195, lon: place.lon })

describe('distance', () => {
  it('matches a known distance', () => {
    const stockholm = { lat: 59.3293, lon: 18.0686 }
    const paris = { lat: 48.8566, lon: 2.3522 }
    expect(greatCircleKm(stockholm, paris)).toBeCloseTo(1544, -1)
  })
  it('takes the short way over the date line', () => {
    expect(greatCircleKm({ lat: 0, lon: 179.5 }, { lat: 0, lon: -179.5 })).toBeCloseTo(111.2, 0)
  })
  it('wraps longitudes and finds points in boxes over the date line', () => {
    expect(wrapLon(190)).toBe(-170)
    expect(wrapLon(-541)).toBe(179)
    expect(bboxContains([170, -50, 190, 0], { lat: -10, lon: -175 })).toBe(true)
    expect(bboxContains([170, -50, 190, 0], { lat: -10, lon: 160 })).toBe(false)
  })
})

describe('scoring', () => {
  it('gives full points on the spot and 37% one decay distance away', () => {
    expect(at({}).points.total).toBe(5000)
    expect(at({ guess: kmNorth(100) }).points.total).toBeCloseTo(1839, -1)
  })
  it('scales with the frame: 2 km off is poor in Paris and perfect on the globe', () => {
    const paris = decayKm({ level: 'city', bbox: [2.25, 48.81, 2.42, 48.91] })
    expect(paris).toBeGreaterThan(1.2)
    expect(paris).toBeLessThan(2)
    expect(at({ guess: kmNorth(2), decayKm: paris }).points.base).toBeLessThan(1800)
    expect(
      at({ guess: kmNorth(2), decayKm: decayKm({ level: 'world', bbox: [-180, -85, 180, 85] }) }).points.base,
    ).toBeGreaterThan(4990)
  })
  it('measures from the edge of the place', () => {
    const wide = { ...place, radiusKm: 30 }
    expect(at({ place: wide, guess: kmNorth(29) }).points.base).toBe(5000)
    expect(at({ place: wide, guess: kmNorth(130) }).distanceKm).toBeCloseTo(100, 0)
  })
  it('pays for speed only when the guess is good', () => {
    expect(at({ timeLeft: 0.5 }).points.speed).toBe(250)
    expect(at({ timeLeft: 1, guess: kmNorth(2000) }).points.speed).toBe(0)
  })
  it('pays a circle that holds the place, and never charges for a miss', () => {
    expect(at({ circle: 'small', guess: kmNorth(24) }).points.circle).toBe(1000)
    expect(at({ circle: 'small', guess: kmNorth(26) }).points.circle).toBe(0)
    expect(at({ circle: 'large', guess: kmNorth(140) }).points.circle).toBe(200)
  })
  it('doubles everything in a double final', () => {
    expect(at({ timeLeft: 1, circle: 'small', multiplier: 2 }).points.total).toBe(13_000)
  })
})

describe('round rules', () => {
  it.each([
    [0, 1, false],
    [1, 2, true],
    [1, 3, false],
    [2, 3, true],
    [2, 4, false],
    [3, 4, true],
    [0, 2, false],
  ])('%i of %i locked: countdown %s', (locked, playing, due) => expect(countdownDue(locked, playing)).toBe(due))

  it('keeps the reveal short with many players, and works with none', () => {
    expect(revealTimeline(30).end).toBeLessThan(20_000)
    expect(revealTimeline(0).truthAt).toBe(revealTimeline(0).pinsAt)
  })
  it('never goes darker than chosen', () => {
    expect(tonesUpTo('light')).toEqual(['light'])
    expect(tonesUpTo('dark-history')).toEqual(['light', 'dark-history'])
  })
})
