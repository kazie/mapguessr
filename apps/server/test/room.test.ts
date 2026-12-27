import { DEFAULT_SETTINGS, MAX_PLAYERS, type Phase, type RoomView, type ServerMessage } from '@mapguessr/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openDb, type DB } from '../src/db.ts'
import { loadGameJson } from '../src/games.ts'
import { hasSeen, insertQuestion } from '../src/questions.ts'
import type { Connection } from '../src/room.ts'
import { Rooms } from '../src/rooms.ts'
import { FRAMES, keyOf, makeQuestion, SPOT } from './support.ts'

let db: DB
let rooms: Rooms
beforeEach(() => {
  vi.useFakeTimers()
  db = openDb(':memory:')
  for (const id of ['a', 'b', 'c']) insertQuestion(db, makeQuestion(id))
  rooms = new Rooms({ db, frames: FRAMES, waitScale: 1 })
})
afterEach(() => {
  rooms.stop()
  vi.useRealTimers()
})

function openRoom() {
  const room = rooms.create('test')
  if (!room) throw new Error('No room')
  return room
}

/** One browser tab or screen, and all it was sent. */
class Tab implements Connection {
  readonly sent: ServerMessage[] = []
  send(message: ServerMessage) {
    this.sent.push(message)
  }
  get view(): RoomView {
    const view = this.sent.findLast((message) => message.type === 'view')?.view
    if (!view) throw new Error('No view yet')
    return view
  }
  get phase(): Phase {
    return this.view.phase
  }
}

function enter(room: ReturnType<typeof openRoom>, name: string) {
  const tab = new Tab()
  const session = room.enter(tab, keyOf(name))
  return { tab, session }
}

function join(room: ReturnType<typeof openRoom>, name: string) {
  const { tab, session } = enter(room, name)
  session?.receive({ type: 'join', name })
  if (!session) throw new Error(`${name} was turned away`)
  return { tab, session }
}

describe('a room', () => {
  it('plays a game by its own clock and saves it', () => {
    const room = openRoom()
    const { tab, session } = join(room, 'Ann')
    session.receive({ type: 'settings', settings: { ...DEFAULT_SETTINGS, rounds: 5, breakSec: 15 } })
    expect(tab.phase).toEqual({ kind: 'lobby', matching: { unseen: 3, total: 3 } })
    session.receive({ type: 'start' })
    // Three questions match, so the game has three rounds instead of five.
    expect(tab.phase).toMatchObject({ kind: 'read', round: { index: 0, count: 3 } })
    vi.advanceTimersByTime(3 * 90_000)
    expect(tab.phase.kind).toBe('final')
    if (tab.phase.kind !== 'final') return
    const saved: unknown = JSON.parse(loadGameJson(db, tab.phase.gameId) ?? '')
    expect(saved).toMatchObject({ id: tab.phase.gameId, players: [{ name: 'Ann' }], rounds: [{}, {}, {}] })
    session.receive({ type: 'to-lobby' })
    expect(tab.phase).toEqual({ kind: 'lobby', matching: { unseen: 0, total: 3 } })
  })

  it('tells the host when no question matches', () => {
    const { tab, session } = join(openRoom(), 'Ann')
    session.receive({ type: 'settings', settings: { ...DEFAULT_SETTINGS, difficulty: 'hard' } })
    session.receive({ type: 'start' })
    expect(tab.sent.at(-1)).toMatchObject({ type: 'error' })
    expect(tab.phase.kind).toBe('lobby')
  })

  it('counts a question as seen by everyone it was shown to, and only by them', () => {
    const room = openRoom()
    const ann = join(room, 'Ann')
    enter(room, 'Visitor')
    ann.session.receive({ type: 'start' })
    const current = ['a', 'b', 'c'].filter((id) => hasSeen(db, keyOf('Ann'), id))
    expect(current).toHaveLength(1)
    expect(hasSeen(db, keyOf('Visitor'), current[0])).toBe(true)
    expect(hasSeen(db, keyOf('Late'), current[0])).toBe(false)
    enter(room, 'Late')
    expect(hasSeen(db, keyOf('Late'), current[0])).toBe(true)
    ann.session.leave()
    enter(room, 'Ann')
    expect(db.prepare('SELECT max(times) AS times FROM seen').get()).toEqual({ times: 1 })
  })

  it('tells nobody about a pin, and gives it back to a player who returns', () => {
    const room = openRoom()
    const ann = join(room, 'Ann')
    const bo = join(room, 'Bo')
    ann.session.receive({ type: 'start' })
    vi.advanceTimersByTime(9000)
    const before = [ann.tab.sent.length, bo.tab.sent.length]
    bo.session.receive({ type: 'pin', ...SPOT, circle: null })
    expect([ann.tab.sent.length, bo.tab.sent.length]).toEqual(before)
    expect(enter(room, 'Bo').tab.phase).toMatchObject({ kind: 'guess', yourPin: SPOT })
  })

  it('replaces the older of two tabs, which can do nothing any more', () => {
    const room = openRoom()
    const first = join(room, 'Ann')
    const second = enter(room, 'Ann')
    expect(first.tab.sent.at(-1)).toEqual({ type: 'bye', reason: 'replaced' })
    first.session.receive({ type: 'leave' })
    first.session.leave()
    expect(second.tab.view.players).toMatchObject([{ name: 'Ann', connected: true }])
  })

  it('keeps a kicked browser out for a while', () => {
    const room = openRoom()
    const ann = join(room, 'Ann')
    const bo = join(room, 'Bo')
    ann.session.receive({ type: 'kick', playerId: bo.tab.view.youId ?? '' })
    expect(bo.tab.sent.at(-1)).toEqual({ type: 'bye', reason: 'kicked' })
    const again = enter(room, 'Bo')
    expect(again.session).toBeUndefined()
    expect(again.tab.sent).toEqual([{ type: 'bye', reason: 'kicked' }])
    vi.advanceTimersByTime(5 * 60_000)
    expect(enter(room, 'Bo').session).toBeDefined()
  })

  it('turns newcomers away when it is full, but not its own players', () => {
    const room = openRoom()
    for (let i = 0; i < MAX_PLAYERS; i++) join(room, `P${i}`).session.leave()
    expect(enter(room, 'Late').tab.sent).toEqual([{ type: 'bye', reason: 'full' }])
    expect(enter(room, 'P3').session).toBeDefined()
  })

  it('lets a screen watch and nothing else', () => {
    const room = openRoom()
    const screen = new Tab()
    const session = room.enter(screen, null)
    join(room, 'Ann')
    expect(screen.view).toMatchObject({ youId: null, players: [{ name: 'Ann' }] })
    session?.receive({ type: 'start' })
    expect(screen.sent.at(-1)).toMatchObject({ type: 'error' })
    expect(screen.phase.kind).toBe('lobby')
  })

  it('goes on when the game cannot be saved', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { tab, session } = join(openRoom(), 'Ann')
    session.receive({ type: 'start' })
    db.exec('DROP TABLE games')
    vi.advanceTimersByTime(3 * 90_000)
    expect(tab.phase.kind).toBe('final')
    expect(errors).toHaveBeenCalledOnce()
    errors.mockRestore()
  })
})

describe('idle rooms', () => {
  it('are removed when no player has been connected for half an hour, even with a screen on', () => {
    const room = openRoom()
    const screen = new Tab()
    room.enter(screen, null)
    const { session } = join(room, 'Ann')
    vi.advanceTimersByTime(3 * 60 * 60_000)
    expect(rooms.get(room.code)).toBe(room)
    session.leave()
    vi.advanceTimersByTime(29 * 60_000)
    expect(rooms.get(room.code.toLowerCase())).toBe(room)
    vi.advanceTimersByTime(2 * 60_000)
    expect(rooms.get(room.code)).toBeUndefined()
    expect(screen.sent.at(-1)).toEqual({ type: 'bye', reason: 'no-room' })
  })
})
