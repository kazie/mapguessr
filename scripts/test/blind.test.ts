import { describe, expect, it } from 'vitest'
import { blindRound, judgeBlind, scorePins, type Blind } from '../questions/blind.ts'
import { at, FRAMES, storedQuestion } from './fixtures.ts'

const world = FRAMES.get('world')!
const { place } = storedQuestion()
const HERE = at(55, 15)
const FAR = at(-40, 170)

describe('scorePins', () => {
  const pin = (people: number, position: typeof HERE | null) => ({ name: 'Mudville', people, position })
  it('gives each pin its share of the points', () => {
    const { pins } = scorePins([pin(60, HERE), pin(40, FAR), pin(1, null)], { place, frame: world })
    expect(pins[0]).toEqual({ name: 'Mudville', people: 60, share: 1 })
    expect(pins[1].share).toBeLessThan(0.05)
    expect(pins[2].share).toBeNull()
  })
  it('says how far the pins agree', () => {
    const agreement = (...people: [number, number]) =>
      scorePins([pin(people[0], HERE), pin(people[1], FAR)], { place, frame: world }).agreement
    expect(agreement(100, 0)).toBe(1)
    expect(agreement(90, 10)).toBeGreaterThan(agreement(50, 50))
  })
})

describe('judgeBlind', () => {
  const blind = (agreement: number, ...pins: [people: number, share: number | null][]): Blind => ({
    pins: pins.map(([people, share]) => ({ name: 'Mudville', people, share })),
    agreement,
  })
  it('measures the difficulty by the points people get on average', () => {
    expect(judgeBlind(blind(1, [70, 1], [30, 0]))).toEqual({ difficulty: 'easy', flaw: null })
    expect(judgeBlind(blind(1, [50, 1], [50, 0]))).toEqual({ difficulty: 'normal', flaw: null })
    expect(judgeBlind(blind(1, [20, 1], [80, 0]))).toEqual({ difficulty: 'hard', flaw: null })
  })
  it('fails what nearly everybody gets', () => {
    expect(judgeBlind(blind(1, [60, 1], [40, 0.9]))).toEqual({ difficulty: 'easy', flaw: 'too-easy' })
  })
  it('fails what nobody can reason about, but not a shared wrong guess', () => {
    expect(judgeBlind(blind(0.1, [5, 1], [95, 0]))).toEqual({ difficulty: 'hard', flaw: 'pure-luck' })
    expect(judgeBlind(blind(0.8, [5, 1], [95, 0]))).toEqual({ difficulty: 'hard', flaw: null })
  })
  it('says nothing when the map knows too few of the places', () => {
    expect(judgeBlind(blind(1, [40, 1], [60, null]))).toEqual({ difficulty: null, flaw: null })
    expect(judgeBlind(blind(0))).toEqual({ difficulty: null, flaw: null })
  })
})

it('asks for forecasts without showing the answer', async () => {
  const { id, question } = storedQuestion()
  const briefs: string[] = []
  const rounds = await blindRound([{ id, question, frame: world, place }], {
    forecast: async (n, brief) => {
      briefs.push(brief)
      return n === 0 ? null : { forecasts: [{ id, pins: [{ place: 'Mudville', area: 'Freedonia', people: 100 }] }] }
    },
    geocode: async (query) => (query === 'Mudville, Freedonia' ? HERE : null),
  })
  expect(rounds.get(id)?.pins).toEqual([
    { name: 'Mudville, Freedonia', people: 100, share: 1 },
    { name: 'Mudville, Freedonia', people: 100, share: 1 },
  ])
  for (const brief of briefs) {
    expect(brief).toContain(question)
    for (const secret of [place.label, place.qid]) expect(brief).not.toContain(secret)
  }
})
