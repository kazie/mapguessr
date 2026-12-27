import { DEFAULT_SETTINGS, FINAL_COUNTDOWN_MS, MAX_PLAYERS, MAX_POINTS } from '@mapguessr/shared'
import { describe, expect, it } from 'vitest'
import { SPOT, Table } from './support.ts'

const settings = DEFAULT_SETTINGS

describe('joining', () => {
  it('makes the first who joins the host', () => {
    const table = new Table(['Ann', 'Bo'])
    expect(table.host).toBe('Ann')
    table.send('Bo', { type: 'settings', settings: { ...settings, rounds: 5 } })
    table.send('Bo', { type: 'start' })
    expect(table.view().settings.rounds).toBe(10)
    expect(table.kind).toBe('lobby')
    expect(table.effects).toMatchObject([{ kind: 'error' }, { kind: 'error' }])
  })

  it('renames in the lobby only', () => {
    const table = new Table(['Ann'])
    table.send('Ann', { type: 'join', name: 'Annie' })
    expect(table.view().players).toMatchObject([{ name: 'Annie' }])
    table.send('Ann', { type: 'start' })
    table.send('Ann', { type: 'join', name: 'Ann' })
    expect(table.view().players).toMatchObject([{ name: 'Annie' }])
  })

  it('gives everyone their own colour, and reuses those of people who left', () => {
    const table = new Table(['Ann', 'Bo', 'Cy'])
    table.send('Bo', { type: 'leave' })
    table.join('Di')
    expect(table.view().players.map(({ name, color }) => [name, color])).toEqual([
      ['Ann', 0],
      ['Cy', 2],
      ['Di', 1],
    ])
  })

  it('plays the current question when the map is not open yet', () => {
    const table = new Table(['Ann'])
    table.start()
    table.join('Bo')
    table.openMap()
    table.lock('Bo', SPOT)
    expect(table.phase('guess').lockedIds).toEqual([table.idOf('Bo')])
  })

  it('plays from the next question when the map is open, and holds up nobody until then', () => {
    const table = new Table(['Ann'], { breakSec: null })
    table.startGuessing()
    table.join('Bo')
    expect(table.phase('guess').playingIds).toEqual([table.idOf('Ann')])
    table.pin('Bo', SPOT)
    expect(table.effects.at(-1)).toMatchObject({ kind: 'error' })
    table.lock('Ann', SPOT)
    expect(table.phase('reveal').results).toHaveLength(1)
    table.next()
    table.openMap()
    expect(table.phase('guess').playingIds).toContain(table.idOf('Bo'))
  })

  it('turns people away when the room is full', () => {
    const table = new Table(Array.from({ length: MAX_PLAYERS }, (_, i) => `P${i}`))
    expect(new Set(table.view().players.map(({ color }) => color)).size).toBe(MAX_PLAYERS)
    table.join('Late')
    expect(table.view().players).toHaveLength(MAX_PLAYERS)
    expect(table.effects).toMatchObject([{ kind: 'bye', reason: 'full' }])
  })
})

describe('losing the connection', () => {
  it('keeps seat, score and pin', () => {
    const table = new Table(['Ann', 'Bo'], { breakSec: null })
    table.startGuessing()
    table.lock('Ann', SPOT)
    table.lock('Bo', SPOT)
    table.next()
    table.openMap()
    const id = table.idOf('Bo')
    table.pin('Bo', SPOT)
    table.disconnect('Bo')
    expect(table.view().players[1]).toMatchObject({ connected: false, score: MAX_POINTS })
    table.reconnect('Bo')
    expect(table.view('Bo')).toMatchObject({ youId: id, phase: { yourPin: SPOT } })
    expect(table.view().players[1]).toMatchObject({ connected: true, score: MAX_POINTS })
  })

  it('counts the pin of someone who is away, and leaves out who never placed one', () => {
    const table = new Table(['Ann', 'Bo', 'Cy'])
    table.startGuessing()
    table.pin('Bo', SPOT)
    table.disconnect('Bo')
    table.disconnect('Cy')
    table.lock('Ann', SPOT)
    const { results } = table.phase('reveal')
    expect(results.map(({ playerId }) => playerId).sort()).toEqual([table.idOf('Ann'), table.idOf('Bo')])
    expect(table.scoreOf('Bo')).toBe(MAX_POINTS)
  })

  it('ends the round when the last one who was still guessing disappears', () => {
    const table = new Table(['Ann', 'Bo'])
    table.startGuessing()
    table.lock('Ann', SPOT)
    table.disconnect('Bo')
    expect(table.kind).toBe('reveal')
  })

  it('does not count absent players for the final countdown', () => {
    const table = new Table(['Ann', 'Bo', 'Cy', 'Di'])
    table.startGuessing()
    table.disconnect('Di')
    table.lock('Ann', SPOT)
    expect(table.phase('guess').hurry).toBe(false)
    table.disconnect('Cy')
    expect(table.phase('guess')).toMatchObject({ hurry: true, deadline: table.now + FINAL_COUNTDOWN_MS })
  })
})

describe('when everyone is gone', () => {
  it('stands still and goes on with the time that was left', () => {
    const table = new Table(['Ann'])
    table.startGuessing()
    table.wait(5000)
    table.pin('Ann', SPOT)
    table.disconnect('Ann')
    const left = table.now
    table.wait(10 * 60_000)
    // What a TV gets: the clock of the moment everyone left.
    expect(table.view()).toMatchObject({ now: left, paused: true, phase: { kind: 'guess' } })
    table.reconnect('Ann')
    expect(table.view()).toMatchObject({ now: table.now, paused: false })
    expect(table.phase('guess').deadline).toBe(table.now + 40_000)
  })

  it('stands still while reading and in a break too', () => {
    const table = new Table(['Ann'], { breakSec: 15 })
    table.start()
    const { opensAt } = table.phase('read')
    const left = (opensAt ?? 0) - table.now
    table.disconnect('Ann')
    table.wait(60_000)
    table.reconnect('Ann')
    expect(table.phase('read').opensAt).toBe(table.now + left)

    table.openMap()
    table.lock('Ann', SPOT)
    const { nextAt } = table.phase('reveal')
    const breakLeft = (nextAt ?? 0) - table.now
    table.disconnect('Ann')
    table.wait(60_000)
    table.reconnect('Ann')
    expect(table.phase('reveal').nextAt).toBe(table.now + breakLeft)
  })

  it('does not lose speed bonus over a pause', () => {
    const table = new Table(['Ann', 'Bo'], { speedBonus: true })
    table.startGuessing()
    table.lock('Ann', SPOT)
    table.pin('Bo', SPOT)
    table.disconnect('Ann')
    table.disconnect('Bo')
    table.wait(60_000)
    table.reconnect('Bo')
    table.send('Bo', { type: 'lock' })
    expect(table.phase('reveal').results.map(({ points }) => points.speed)).toEqual([500, 500])
  })

  it('goes back to the lobby when everyone has left for good', () => {
    const table = new Table(['Ann'])
    table.startGuessing()
    table.send('Ann', { type: 'leave' })
    expect(table.view()).toMatchObject({ hostId: null, players: [], phase: { kind: 'lobby' } })
    table.join('Bo')
    expect(table.host).toBe('Bo')
  })
})

describe('leaving', () => {
  it('takes pins and results along, and passes the controls on at once', () => {
    const table = new Table(['Ann', 'Bo', 'Cy'], { breakSec: null })
    table.startGuessing()
    for (const name of ['Ann', 'Bo', 'Cy']) table.lock(name, SPOT)
    table.send('Ann', { type: 'leave' })
    expect(table.view('Ann').youId).toBeNull()
    expect(table.host).toBe('Bo')
    const ids = table.view().players.map(({ id }) => id)
    expect(table.phase('reveal').results.map(({ playerId }) => playerId)).toEqual(ids)
  })

  it('ends the round when the others have all locked', () => {
    const table = new Table(['Ann', 'Bo'])
    table.startGuessing()
    table.lock('Ann', SPOT)
    table.send('Bo', { type: 'leave' })
    expect(table.phase('reveal').results).toHaveLength(1)
  })

  it('starts over for someone who comes back', () => {
    const table = new Table(['Ann', 'Bo'], { breakSec: null })
    table.startGuessing()
    table.lock('Ann', SPOT)
    table.lock('Bo', SPOT)
    table.send('Bo', { type: 'leave' })
    table.join('Bo')
    expect(table.scoreOf('Bo')).toBe(0)
  })
})

describe('kicking', () => {
  it('is for the host, and not for the host themself', () => {
    const table = new Table(['Ann', 'Bo'])
    table.send('Bo', { type: 'kick', playerId: table.idOf('Ann') })
    table.send('Ann', { type: 'kick', playerId: table.idOf('Ann') })
    expect(table.view().players).toHaveLength(2)
    table.send('Ann', { type: 'kick', playerId: table.idOf('Bo') })
    expect(table.view().players).toMatchObject([{ name: 'Ann' }])
    expect(table.effects.at(-1)).toMatchObject({ kind: 'bye', reason: 'kicked' })
  })
})

describe('a host who loses the connection', () => {
  it('is replaced after 15 seconds by who has been there longest', () => {
    const table = new Table(['Ann', 'Bo', 'Cy'])
    table.disconnect('Ann')
    table.wait(14_999)
    expect(table.host).toBe('Ann')
    table.wait(1)
    expect(table.host).toBe('Bo')
    table.reconnect('Ann')
    expect(table.host).toBe('Bo')
  })

  it('stays host when they return in time', () => {
    const table = new Table(['Ann', 'Bo'])
    table.disconnect('Ann')
    table.wait(10_000)
    table.reconnect('Ann')
    table.wait(60_000)
    expect(table.host).toBe('Ann')
  })

  it('stays host while nobody else is there', () => {
    const table = new Table(['Ann', 'Bo'])
    table.disconnect('Bo')
    table.disconnect('Ann')
    table.wait(60_000)
    expect(table.host).toBe('Ann')
    table.reconnect('Bo')
    table.wait(0)
    expect(table.host).toBe('Bo')
  })
})

describe('a hosted game', () => {
  const hosted = { mode: 'hosted' } as const

  it('has a host who runs the show and does not play', () => {
    const table = new Table(['Ann', 'Bo'], hosted)
    expect(table.view().players).toMatchObject([
      { name: 'Ann', plays: false },
      { name: 'Bo', plays: true },
    ])
    table.startGuessing()
    expect(table.phase('guess').playingIds).toEqual([table.idOf('Bo')])
    table.pin('Ann', SPOT)
    expect(table.effects.at(-1)).toMatchObject({ kind: 'error' })
    table.lock('Bo', SPOT)
    expect(table.phase('reveal').results).toHaveLength(1)
  })

  it('needs a player besides the host', () => {
    const table = new Table(['Ann'], hosted)
    table.start()
    expect(table.kind).toBe('lobby')
    expect(table.effects).toMatchObject([{ kind: 'error' }])
  })

  it('opens the map and moves on only when the host says so', () => {
    const table = new Table(['Ann', 'Bo'], { ...hosted, breakSec: 15 })
    table.start()
    expect(table.phase('read').opensAt).toBeNull()
    table.wait(10 * 60_000)
    expect(table.kind).toBe('read')
    table.send('Ann', { type: 'open-map' })
    table.lock('Bo', SPOT)
    expect(table.phase('reveal').nextAt).toBeNull()
    table.wait(10 * 60_000)
    expect(table.kind).toBe('reveal')
    table.send('Ann', { type: 'next' })
    expect(table.phase('read').round.index).toBe(1)
  })

  it('does not end a round because the players are away for a moment', () => {
    const table = new Table(['Ann', 'Bo'], hosted)
    table.startGuessing()
    table.disconnect('Bo')
    expect(table.kind).toBe('guess')
    table.reconnect('Bo')
    table.lock('Bo', SPOT)
    expect(table.phase('reveal').results).toHaveLength(1)
  })

  it('lets the host start the final countdown, once', () => {
    const table = new Table(['Ann', 'Bo'], hosted)
    table.startGuessing()
    table.send('Ann', { type: 'hurry' })
    const { hurry, deadline } = table.phase('guess')
    expect({ hurry, deadline }).toEqual({ hurry: true, deadline: table.now + FINAL_COUNTDOWN_MS })
    table.wait(5000)
    table.send('Ann', { type: 'hurry' })
    expect(table.phase('guess').deadline).toBe(deadline)
  })

  it('has no hurry or open-map in a battle', () => {
    const table = new Table(['Ann', 'Bo'])
    table.start()
    table.send('Ann', { type: 'open-map' })
    expect(table.kind).toBe('read')
    table.openMap()
    table.send('Ann', { type: 'hurry' })
    expect(table.phase('guess').hurry).toBe(false)
  })

  it('leaves the host out of the final ranking and the recap', () => {
    const table = new Table(['Ann', 'Bo'], hosted, 1)
    table.startGuessing()
    table.lock('Bo', SPOT)
    table.next()
    expect(table.phase('final').ranking).toMatchObject([{ name: 'Bo' }])
    expect(table.recap?.players).toMatchObject([{ name: 'Bo' }])
  })

  it('lends the controls to a player, who keeps playing, until the host returns', () => {
    const table = new Table(['Ann', 'Bo', 'Cy'], hosted)
    table.startGuessing()
    table.disconnect('Ann')
    table.wait(15_000)
    expect(table.host).toBe('Bo')
    expect(table.view().players.map(({ plays }) => plays)).toEqual([false, true, true])
    table.lock('Bo', SPOT)
    table.lock('Cy', SPOT)
    table.next()
    table.openMap()
    expect(table.phase('guess').playingIds).toEqual([table.idOf('Bo'), table.idOf('Cy')])
    table.reconnect('Ann')
    expect(table.host).toBe('Ann')
  })

  it('keeps the successor playing when the host leaves for good, until the lobby', () => {
    const table = new Table(['Ann', 'Bo', 'Cy'], hosted)
    table.startGuessing()
    table.send('Ann', { type: 'leave' })
    expect(table.host).toBe('Bo')
    expect(table.view().players.every(({ plays }) => plays)).toBe(true)
    expect(table.phase('guess').playingIds).toContain(table.idOf('Bo'))
    table.send('Bo', { type: 'to-lobby' })
    expect(table.view().players).toMatchObject([{ name: 'Bo', plays: false }, { plays: true }])
  })

  it('lets a stand-in take over for good by switching to a battle, but not by kicking the host', () => {
    const table = new Table(['Ann', 'Bo'], hosted)
    table.disconnect('Ann')
    table.wait(15_000)
    table.send('Bo', { type: 'kick', playerId: table.idOf('Ann') })
    expect(table.view().players).toHaveLength(2)
    table.send('Bo', { type: 'settings', settings })
    table.reconnect('Ann')
    expect(table.host).toBe('Bo')
    expect(table.view().players.every(({ plays }) => plays)).toBe(true)
  })

  it('waits for the absent host only when nobody else can take over', () => {
    const table = new Table(['Ann', 'Bo'], hosted)
    table.start()
    table.disconnect('Ann')
    table.wait(15_000)
    table.send('Bo', { type: 'open-map' })
    expect(table.kind).toBe('guess')
  })
})
