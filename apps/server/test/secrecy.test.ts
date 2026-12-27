import {
  DEFAULT_SETTINGS,
  REGIONS,
  type LatLon,
  type Question,
  type ServerMessage,
  type Settings,
} from '@mapguessr/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openDb } from '../src/db.ts'
import { insertQuestion } from '../src/questions.ts'
import type { Session } from '../src/room.ts'
import { Rooms } from '../src/rooms.ts'
import { FRAME, FRAMES, keyOf, makeQuestion } from './support.ts'

/**
 * Plays whole games and records every message to every recipient. The server's own idea of "revealed" isn't trusted:
 * a question counts as revealed from the first message that says so to a client, and all before that is searched.
 */

const ROUNDS = 5
const QUESTIONS: Question[] = Array.from({ length: ROUNDS }, (_, i) =>
  makeQuestion(`slug-with-answer-${i}`, {
    question: `Which place is meant by riddle ${i}?`,
    region: REGIONS[i],
    difficulty: 'hard',
    tone: 'dark-recent',
    place: { qid: `Q90${i}1`, label: `Secretville ${i}`, lat: 1.2345 + i, lon: 3.4567 + i, radiusKm: 7.891 + i },
    explanation: `It is there because of reason ${i}.`,
    sources: [
      {
        url: `https://example.org/source-${i}`,
        title: `Title ${i} here`,
        publisher: `Publisher ${i} here`,
        quote: `Quote ${i} here`,
        accessed: '2026-01-01',
      },
    ],
    verification: { verifiedAt: '2026-01-01T00:00:00Z', notes: `Notes ${i} here` },
  }),
)

const PLAYERS = ['Ann', 'Bo', 'Cy', 'Late']
/** Different for every player and round, so that a number in a message tells whose pin it is. */
const pinOf = (name: string, round: number): LatLon => ({
  lat: 20 + PLAYERS.indexOf(name) + round / 100 + 0.00321,
  lon: 40 + PLAYERS.indexOf(name) + round / 100 + 0.00654,
})

interface Delivery {
  to: string
  message: ServerMessage
}

let rooms: Rooms
let log: Delivery[]
beforeEach(() => {
  vi.useFakeTimers()
  const db = openDb(':memory:')
  for (const question of QUESTIONS) insertQuestion(db, question)
  rooms = new Rooms({ db, frames: FRAMES, waitScale: 1 })
  log = []
})
afterEach(() => {
  rooms.stop()
  vi.useRealTimers()
})

function lastPhase(to: string) {
  const last = log.findLast((delivery) => delivery.to === to && delivery.message.type === 'view')?.message
  if (last?.type !== 'view') throw new Error(`${to} has no view`)
  return last.view.phase
}

/** Everyone who can be in a room: players, someone who hasn't joined, a screen, a late joiner and a lost connection. */
function playGame(change: Partial<Settings>): void {
  const room = rooms.create('test')
  const sessions = new Map<string, Session>()
  const connect = (name: string) => {
    const connection = { send: (message: ServerMessage) => void log.push({ to: name, message }), close: () => {} }
    const session = room?.enter(connection, name === 'Screen' ? null : keyOf(name))
    if (session) sessions.set(name, session)
  }
  const send = (name: string, message: Parameters<Session['receive']>[0]) => sessions.get(name)?.receive(message)

  for (const name of ['Host', 'Ann', 'Bo', 'Cy', 'Screen', 'Visitor']) connect(name)
  for (const name of ['Host', 'Ann', 'Bo', 'Cy']) send(name, { type: 'join', name })
  send('Host', {
    type: 'settings',
    settings: { ...DEFAULT_SETTINGS, rounds: ROUNDS, darkestTone: 'dark-recent', circles: true, ...change },
  })
  send('Host', { type: 'start' })

  for (let round = 0; round < ROUNDS; round++) {
    expect(lastPhase('Ann').kind).toBe('read')
    if (round === 1) connect('Late')
    if (round === 2) connect('Ann')
    if (change.mode === 'hosted') send('Host', { type: 'open-map' })
    else vi.advanceTimersByTime(9000)

    expect(lastPhase('Ann').kind).toBe('guess')
    if (round === 1) send('Late', { type: 'join', name: 'Late' })
    if (round === 3) connect('Bo')
    for (const name of PLAYERS) send(name, { type: 'pin', ...pinOf(name, round), circle: 'small' })
    // Cy never locks and loses the connection for a moment, so everyone gets new views while pins are down.
    sessions.get('Cy')?.leave()
    connect('Cy')
    for (const name of ['Host', 'Ann', 'Bo', 'Visitor', 'Screen']) send(name, { type: 'lock' })
    send('Host', { type: 'next' })
    vi.advanceTimersByTime(60_000)

    expect(lastPhase('Ann').kind).toBe('reveal')
    send('Host', { type: 'next' })
  }
  expect(lastPhase('Ann').kind).toBe('final')
}

const HIDDEN_KEYS = ['place', 'region', 'difficulty', 'tone', 'sources', 'explanation', 'verification', 'results']

/** Every key and value in a message, without the settings: those are the host's choices, not the question's. */
function contents(message: ServerMessage): { keys: string[]; values: unknown[] } {
  const keys: string[] = []
  const values: unknown[] = []
  JSON.stringify(message, (key, value: unknown) => {
    if (key === 'settings') return undefined
    keys.push(key)
    values.push(value)
    return value
  })
  return { keys, values }
}

const secretsOf = ({ id, region, difficulty, tone, place, explanation, sources, verification }: Question) => [
  ...[id, region, difficulty, tone, explanation, verification.notes],
  ...Object.values(place),
  ...sources.flatMap(({ url, title, publisher, quote }) => [url, title, publisher, quote]),
]

function searchLog(): { problems: string[]; revealedTo: Map<string, number> } {
  const problems: string[] = []
  const revealedTo = new Map<string, number>()
  const questionOf = (text: string) => QUESTIONS.findIndex(({ question }) => question === text)
  const roundOf = new Map<number, number>()
  const revealed = new Set<number>()

  for (const { to, message } of log) {
    const { keys, values } = contents(message)
    const phase = message.type === 'view' ? message.view.phase : null
    if (phase?.kind === 'reveal') {
      const current = questionOf(phase.question.question)
      revealed.add(current)
      roundOf.set(phase.round.index, current)
      revealedTo.set(to, (revealedTo.get(to) ?? 0) + 1)
    } else if (phase?.kind !== 'final') {
      // A final ranking has a `place` of its own: first, second, third.
      for (const key of HIDDEN_KEYS) if (keys.includes(key)) problems.push(`"${key}" to ${to} in ${phase?.kind}`)
    }
    if (phase?.kind === 'read' && (keys.includes('frame') || values.includes(FRAME.id) || values.includes(FRAME.name)))
      problems.push(`the frame to ${to} while reading`)

    QUESTIONS.forEach((question, i) => {
      if (revealed.has(i)) return
      for (const secret of secretsOf(question))
        if (values.includes(secret)) problems.push(`"${secret}" to ${to} in ${phase?.kind}`)
    })
    for (let round = 0; round < ROUNDS; round++) {
      if (roundOf.has(round)) continue
      for (const name of PLAYERS)
        if (name !== to && Object.values(pinOf(name, round)).some((degrees) => values.includes(degrees)))
          problems.push(`${name}'s pin to ${to} in ${phase?.kind}`)
    }
  }
  return { problems, revealedTo }
}

describe.each([
  ['a battle', { mode: 'battle', breakSec: null }],
  ['a hosted game', { mode: 'hosted' }],
] as const)('%s', (_name, settings) => {
  it('tells nobody a place, a region or a pin before the reveal, and no frame while reading', () => {
    playGame(settings)
    const { problems, revealedTo } = searchLog()
    expect(problems).toEqual([])
    // The search would find things: everyone got every reveal, and each player saw their own pin before it.
    for (const name of ['Host', 'Ann', 'Bo', 'Cy', 'Screen', 'Visitor'])
      expect(revealedTo.get(name)).toBeGreaterThanOrEqual(ROUNDS)
    const guessing = log.filter(({ message }) => message.type === 'view' && message.view.phase.kind === 'guess')
    expect(
      guessing.some(({ to, message }) => to === 'Ann' && contents(message).values.includes(pinOf('Ann', 0).lat)),
    ).toBe(true)
    expect(guessing.every(({ message }) => contents(message).values.includes(FRAME.id))).toBe(true)
  })
})
