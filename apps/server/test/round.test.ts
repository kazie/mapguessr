import { decayKm, FINAL_COUNTDOWN_MS, greatCircleKm, MAX_POINTS, revealTimeline } from '@mapguessr/shared'
import { describe, expect, it } from 'vitest'
import { readMs } from '../src/flow.ts'
import { FRAME, makeQuestion, north, SPOT, Table } from './support.ts'

const GUESS_MS = 45_000

describe('reading', () => {
  it('shows the question first and opens the map by itself in a battle', () => {
    const table = new Table(['Ann'])
    table.start()
    const { opensAt } = table.phase('read')
    expect(opensAt).toBe(table.now + readMs(makeQuestion('q0').question))
    table.wait(readMs(makeQuestion('q0').question) - 1)
    expect(table.kind).toBe('read')
    table.wait(1)
    expect(table.phase('guess').deadline).toBe(table.now + GUESS_MS)
  })
})

describe('guessing', () => {
  it('ends at once when a lone player locks', () => {
    const table = new Table(['Ann'])
    table.startGuessing()
    table.lock('Ann', SPOT)
    expect(table.phase('reveal').startedAt).toBe(table.now)
    expect(table.scoreOf('Ann')).toBe(MAX_POINTS)
  })

  it('does not hurry a lone player', () => {
    const table = new Table(['Ann'])
    table.startGuessing()
    table.pin('Ann', SPOT)
    expect(table.phase('guess').hurry).toBe(false)
  })

  it('gives the second of two players the final countdown', () => {
    const table = new Table(['Ann', 'Bo'])
    table.startGuessing()
    table.lock('Ann', SPOT)
    expect(table.phase('guess')).toMatchObject({
      hurry: true,
      deadline: table.now + FINAL_COUNTDOWN_MS,
      lockedIds: [table.idOf('Ann')],
      playingIds: [table.idOf('Ann'), table.idOf('Bo')],
    })
    table.lock('Bo', SPOT)
    expect(table.kind).toBe('reveal')
  })

  it('starts the final countdown for many players when more than half have locked', () => {
    const names = Array.from({ length: 10 }, (_, i) => `P${i}`)
    const table = new Table(names)
    table.startGuessing()
    for (const name of names.slice(0, 5)) table.lock(name, SPOT)
    expect(table.phase('guess').hurry).toBe(false)
    table.lock(names[5], SPOT)
    expect(table.phase('guess').hurry).toBe(true)
  })

  it('never makes the time longer with the final countdown', () => {
    const table = new Table(['Ann', 'Bo'])
    table.startGuessing()
    const { deadline } = table.phase('guess')
    table.wait(GUESS_MS - 4000)
    table.lock('Ann', SPOT)
    expect(table.phase('guess')).toMatchObject({ hurry: true, deadline })
  })

  it('counts an unlocked pin where it stands when time is up', () => {
    const table = new Table(['Ann', 'Bo'])
    table.startGuessing()
    table.pin('Ann', north(3))
    table.pin('Ann', SPOT)
    table.wait(GUESS_MS + 1000)
    const { results } = table.phase('reveal')
    expect(results).toMatchObject([
      { playerId: table.idOf('Bo'), pin: null, distanceKm: null, points: { total: 0 } },
      { playerId: table.idOf('Ann'), distanceKm: 0, points: { total: MAX_POINTS } },
    ])
  })

  it('accepts a pin that arrives just after the deadline, but not much later', () => {
    const table = new Table(['Ann', 'Bo'])
    table.startGuessing()
    table.wait(GUESS_MS + 300)
    table.pin('Ann', SPOT)
    table.wait(1000)
    table.pin('Bo', SPOT)
    expect(table.phase('reveal').results.map(({ pin }) => pin?.lat)).toEqual([undefined, SPOT.lat])
  })

  it('does not move a locked pin, and needs a pin to lock', () => {
    const table = new Table(['Ann', 'Bo', 'Cy'])
    table.startGuessing()
    table.send('Bo', { type: 'lock' })
    expect(table.phase('guess').lockedIds).toEqual([])
    table.lock('Ann', SPOT)
    table.pin('Ann', north(4))
    expect(table.phase('guess', 'Ann').yourPin).toMatchObject(SPOT)
  })
})

describe('scoring a round', () => {
  it('lists the furthest first and sums up scores over rounds', () => {
    const table = new Table(['Ann', 'Bo', 'Cy'], { breakSec: null })
    table.startGuessing()
    table.lock('Ann', SPOT)
    table.lock('Bo', north(3))
    table.lock('Cy', north(1))
    const { results } = table.phase('reveal')
    expect(results.map(({ playerId }) => playerId)).toEqual(['Bo', 'Cy', 'Ann'].map((name) => table.idOf(name)))
    expect(results[0].distanceKm).toBeCloseTo(greatCircleKm(SPOT, north(3)))

    table.next()
    table.openMap()
    for (const name of ['Ann', 'Bo', 'Cy']) table.lock(name, SPOT)
    expect(table.scoreOf('Ann')).toBe(2 * MAX_POINTS)
    expect(table.scoreOf('Bo')).toBe(MAX_POINTS + results[0].points.total)
  })

  it('doubles only the last round, and only when that is on', () => {
    for (const doubleFinal of [true, false]) {
      const table = new Table(['Ann'], { breakSec: null, doubleFinal }, 2)
      table.startGuessing()
      expect(table.phase('guess').round).toEqual({ index: 0, count: 2, double: false })
      table.lock('Ann', SPOT)
      table.next()
      expect(table.phase('read').round.double).toBe(doubleFinal)
      table.openMap()
      table.lock('Ann', SPOT)
      expect(table.scoreOf('Ann')).toBe(doubleFinal ? 3 * MAX_POINTS : 2 * MAX_POINTS)
    }
  })

  it('gives a speed bonus for the share of the full time that was left, also in the final countdown', () => {
    const table = new Table(['Ann', 'Bo'], { speedBonus: true })
    table.startGuessing()
    table.wait(GUESS_MS / 5)
    table.lock('Ann', SPOT)
    table.wait(GUESS_MS / 5)
    table.lock('Bo', SPOT)
    const { results } = table.phase('reveal')
    expect(results.map(({ points }) => points.speed)).toEqual([400, 300])
  })

  it('gives no speed bonus without a lock, or when it is off', () => {
    const on = new Table(['Ann'], { speedBonus: true })
    on.startGuessing()
    on.pin('Ann', SPOT)
    on.wait(GUESS_MS + 1000)
    expect(on.phase('reveal').results[0].points).toMatchObject({ base: MAX_POINTS, speed: 0 })

    const off = new Table(['Ann'])
    off.startGuessing()
    off.lock('Ann', SPOT)
    expect(off.phase('reveal').results[0].points.speed).toBe(0)
  })

  it('counts confidence circles only when they are on', () => {
    for (const circles of [true, false]) {
      const table = new Table(['Ann'], { circles })
      table.startGuessing()
      table.pin('Ann', SPOT, 'small')
      table.send('Ann', { type: 'lock' })
      const [{ pin, points }] = table.phase('reveal').results
      expect(pin?.circle).toBe(circles ? 'small' : null)
      expect(points.circle).toBe(circles ? 1000 : 0)
    }
  })

  it('scales with the frame', () => {
    const table = new Table(['Ann'])
    table.startGuessing()
    table.lock('Ann', north(decayKm(FRAME) / 111.195))
    expect(table.scoreOf('Ann')).toBeCloseTo(MAX_POINTS / Math.E, -1)
  })
})

describe('after a reveal', () => {
  it('moves on after the animation and the break in a battle', () => {
    const table = new Table(['Ann'], { breakSec: 15 })
    table.startGuessing()
    table.lock('Ann', SPOT)
    const revealMs = revealTimeline(1).end
    expect(table.phase('reveal').nextAt).toBe(table.now + revealMs + 15_000)
    table.wait(revealMs + 15_000 - 1)
    expect(table.kind).toBe('reveal')
    table.wait(1)
    expect(table.phase('read').round.index).toBe(1)
  })

  it('lets only the host skip the break, and nobody the animation', () => {
    const table = new Table(['Ann', 'Bo'])
    table.startGuessing()
    table.lock('Ann', SPOT)
    table.lock('Bo', SPOT)
    table.wait(revealTimeline(2).end - 1)
    table.send('Ann', { type: 'next' })
    expect(table.kind).toBe('reveal')
    table.wait(1)
    table.send('Bo', { type: 'next' })
    expect(table.kind).toBe('reveal')
    expect(table.effects.at(-1)).toMatchObject({ kind: 'error' })
    table.send('Ann', { type: 'next' })
    expect(table.kind).toBe('read')
  })

  it('waits for the host when there is no timed break', () => {
    const table = new Table(['Ann'], { breakSec: null })
    table.startGuessing()
    table.lock('Ann', SPOT)
    expect(table.phase('reveal').nextAt).toBeNull()
    table.wait(60 * 60_000)
    expect(table.kind).toBe('reveal')
    table.send('Ann', { type: 'next' })
    expect(table.kind).toBe('read')
  })
})

describe('the end', () => {
  it('ranks the players, shares places, and saves the whole game', () => {
    const table = new Table(['Ann', 'Bo', 'Cy'], { breakSec: null }, 1)
    table.startGuessing()
    table.lock('Ann', north(2))
    table.lock('Bo', SPOT)
    table.lock('Cy', SPOT)
    table.next()
    const { gameId, ranking } = table.phase('final')
    expect(ranking.map(({ name, place }) => [name, place])).toEqual([
      ['Bo', 1],
      ['Cy', 1],
      ['Ann', 3],
    ])
    expect(table.recap).toMatchObject({
      id: gameId,
      finishedAt: new Date(table.now).toISOString(),
      players: [{ name: 'Bo' }, { name: 'Cy' }, { name: 'Ann' }],
      rounds: [{ question: makeQuestionRevealed('q0'), frame: FRAME, double: true, results: [{}, {}, {}] }],
    })
  })

  it('starts the next game at zero', () => {
    const table = new Table(['Ann'], { breakSec: null }, 1)
    table.startGuessing()
    table.lock('Ann', SPOT)
    table.next()
    table.send('Ann', { type: 'to-lobby' })
    expect(table.kind).toBe('lobby')
    expect(table.scoreOf('Ann')).toBe(0)
    table.start()
    expect(table.phase('read').round.index).toBe(0)
  })

  it('lets the host stop a running game without saving it', () => {
    const table = new Table(['Ann', 'Bo'])
    table.startGuessing()
    table.send('Bo', { type: 'to-lobby' })
    expect(table.kind).toBe('guess')
    table.send('Ann', { type: 'to-lobby' })
    expect(table.kind).toBe('lobby')
    expect(table.recap).toBeUndefined()
  })
})

const makeQuestionRevealed = (id: string) => {
  const { question, category, place, explanation, sources } = makeQuestion(id)
  return { id, question, category, place, explanation, sources }
}
