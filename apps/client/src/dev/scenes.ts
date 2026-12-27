import {
  DEFAULT_SETTINGS,
  revealTimeline,
  toPublic,
  type Phase,
  type PhaseOf,
  type Recap,
  type RoomView,
} from '@mapguessr/shared'
import type { ConnectionStatus } from '@/connection/useRoomConnection.ts'
import {
  fakePlayers,
  fakeRanking,
  fakeRecap,
  fakeResults,
  fakeRound,
  fakeView,
  hostedBy,
  PARIS,
  QUESTIONS,
  WORLD,
} from './fakes.ts'

/** One screen in one state, as `/dev/:scene` shows it. `at` is the moment it is frozen at, in server time. */
export type Scene =
  | { kind: 'room'; view: RoomView | null; status?: ConnectionStatus; error?: string }
  | { kind: 'screen'; view: RoomView | null; status?: ConnectionStatus }
  | { kind: 'recap'; recap: Recap }

const now = Date.now()
const HOSTED = { ...DEFAULT_SETTINGS, mode: 'hosted' } as const

const lobby = (unseen = 214, total = 236): Phase => ({ kind: 'lobby', matching: { unseen, total } })

const read = (length: 'short' | 'long', opensAt: number | null = now + 3000): Phase => ({
  kind: 'read',
  round: fakeRound({ double: length === 'long' }),
  question: toPublic(QUESTIONS[length]),
  startedAt: now - 1000,
  opensAt,
})

const guess = (players: number, change: Partial<PhaseOf<'guess'>> = {}): PhaseOf<'guess'> => ({
  kind: 'guess',
  round: fakeRound(),
  question: toPublic(QUESTIONS.short),
  frame: WORLD,
  startedAt: now - 15_000,
  deadline: now + 30_000,
  hurry: false,
  playingIds: fakePlayers(players).map(({ id }) => id),
  lockedIds: ['p2'],
  yourPin: null,
  ...change,
})
const HURRY = { hurry: true, startedAt: now - 38_000, deadline: now + 7000 }
const PIN = { lat: 38, lon: -40, circle: null }

/** `moment` is a stage of the timeline to stop in. */
function reveal(
  players: number,
  moment: 'travel' | 'pins' | 'truth' | 'points' | 'done',
  { nextInMs = 24_000, long = false }: { nextInMs?: number | null; long?: boolean } = {},
): Phase {
  const question = long ? QUESTIONS.long : QUESTIONS.short
  const results = fakeResults(fakePlayers(players), question, long ? 0.08 : 40)
  const { pinsAt, pinEach, truthAt, pointsAt, end } = revealTimeline(results.filter(({ pin }) => pin).length)
  const elapsed = {
    travel: 1000,
    pins: pinsAt + 2.5 * pinEach,
    truth: truthAt + 1500,
    points: pointsAt + 700,
    done: end + 6000,
  }
  return {
    kind: 'reveal',
    round: fakeRound({ double: long }),
    question,
    frame: long ? PARIS : WORLD,
    startedAt: now - elapsed[moment],
    results,
    nextAt: nextInMs === null ? null : now + nextInMs,
  }
}

const final = (players: number): Phase => ({
  kind: 'final',
  gameId: 'fake-game',
  ranking: fakeRanking(players),
})

const room = (phase: Phase, change?: Partial<RoomView>): Scene => ({ kind: 'room', view: fakeView(phase, change) })
const screen = (phase: Phase, change?: Partial<RoomView>): Scene => ({
  kind: 'screen',
  view: fakeView(phase, { youId: null, ...change }),
})
const closed = (reason: Extract<ConnectionStatus, { kind: 'closed' }>['reason']): Scene => ({
  kind: 'room',
  view: null,
  status: { kind: 'closed', reason },
})

const GUEST = { youId: 'p2' }
const FULL_HOUSE = { players: fakePlayers(30) }
const ALONE = { players: fakePlayers(1) }
const SHOWRUNNER = { settings: HOSTED, players: hostedBy('p1', fakePlayers(6)) }
/** `p1` plays, and the last of six hosts. */
const ONE_GUEST = {
  settings: HOSTED,
  players: hostedBy('p6', [...ALONE.players, ...fakePlayers(6).slice(-1)]),
  youId: 'p6',
  hostId: 'p6',
}
const CIRCLES = { settings: { ...DEFAULT_SETTINGS, circles: true, speedBonus: true } }

export const SCENES: Record<string, Record<string, Scene>> = {
  Joining: {
    'join-empty': room(lobby(), { youId: null, hostId: null, players: [] }),
    'join-lobby': room(lobby(), { youId: null }),
    'join-running': room(guess(6), { youId: null }),
    connecting: { kind: 'room', view: null, status: { kind: 'connecting' } },
    'unknown-room': closed('no-room'),
    kicked: closed('kicked'),
    full: closed('full'),
    'other-tab': closed('replaced'),
  },
  Lobby: {
    'lobby-host': room(lobby()),
    'lobby-guest': room(lobby(), GUEST),
    'lobby-hosted': room(lobby(), SHOWRUNNER),
    'lobby-hosted-empty': room(lobby(), { ...SHOWRUNNER, players: hostedBy('p1', fakePlayers(1)) }),
    'lobby-few-unseen': room(lobby(4, 60)),
    'lobby-few-matching': room(lobby(6, 6)),
    'lobby-none-matching': room(lobby(0, 0)),
    'lobby-30-players': room(lobby(), FULL_HOUSE),
    'lobby-error': { kind: 'room', view: fakeView(lobby(), GUEST), error: 'Only the host can do that.' },
  },
  Question: {
    read: room(read('short')),
    'read-long-double': room(read('long')),
    'read-hosted-host': room(read('short', null), SHOWRUNNER),
    'read-hosted-guest': room(read('short', null), { ...SHOWRUNNER, ...GUEST }),
  },
  Guessing: {
    guess: room(guess(6)),
    'guess-pinned': room(guess(6, { yourPin: PIN })),
    'guess-circles': room(guess(6, { yourPin: { ...PIN, circle: 'medium' } }), CIRCLES),
    'guess-locked': room(guess(6, { yourPin: PIN, lockedIds: ['p1', 'p2'] })),
    'guess-countdown': room(guess(6, { ...HURRY, yourPin: PIN, lockedIds: ['p2', 'p3', 'p4'] })),
    'guess-long-city': room(guess(6, { question: toPublic(QUESTIONS.long), frame: PARIS })),
    'guess-late-joiner': room(guess(6, { playingIds: ['p2', 'p3'] })),
    'guess-alone': room(guess(1, { lockedIds: [] }), ALONE),
    'guess-30-players': room(guess(30, { yourPin: PIN }), FULL_HOUSE),
    'guess-reconnecting': {
      kind: 'room',
      view: fakeView(guess(6, { yourPin: PIN })),
      status: { kind: 'reconnecting' },
    },
    'guess-hosted-host': room(guess(6, { playingIds: ['p2', 'p3', 'p4', 'p5', 'p6'] }), SHOWRUNNER),
    'guess-hosted-hurried': room(
      guess(6, { ...HURRY, playingIds: ['p2', 'p3', 'p4', 'p5', 'p6'], lockedIds: ['p2', 'p3', 'p4'] }),
      SHOWRUNNER,
    ),
  },
  Reveal: {
    'reveal-travel': room(reveal(6, 'travel')),
    'reveal-pins': room(reveal(6, 'pins')),
    'reveal-truth': room(reveal(6, 'truth')),
    'reveal-points': room(reveal(6, 'points')),
    'reveal-done': room(reveal(6, 'done')),
    'reveal-guest': room(reveal(6, 'done', { nextInMs: null }), GUEST),
    'reveal-no-pin': room(reveal(6, 'done'), { youId: 'p4' }),
    'reveal-long-city': room(reveal(6, 'done', { long: true })),
    'reveal-alone': room(reveal(1, 'done'), ALONE),
    'reveal-30-players': room(reveal(30, 'done'), FULL_HOUSE),
    'reveal-hosted-one-player': room(reveal(1, 'done'), ONE_GUEST),
    'reveal-hosted-host': room(reveal(6, 'pins', { nextInMs: null }), SHOWRUNNER),
  },
  Final: {
    final: room(final(6)),
    'final-guest': room(final(6), GUEST),
    'final-alone': room(final(1), ALONE),
    'final-hosted-one-player': room(final(1), ONE_GUEST),
    'final-30-players': room(final(30), FULL_HOUSE),
    recap: { kind: 'recap', recap: fakeRecap() },
  },
  TV: {
    'tv-lobby': screen(lobby()),
    'tv-lobby-30-players': screen(lobby(), FULL_HOUSE),
    'tv-read': screen(read('short')),
    'tv-read-long': screen(read('long')),
    'tv-guess': screen(guess(6)),
    'tv-guess-countdown': screen(guess(6, { ...HURRY, lockedIds: ['p1', 'p2', 'p3', 'p4'] })),
    'tv-guess-30-players': screen(guess(30, { question: toPublic(QUESTIONS.long) }), FULL_HOUSE),
    'tv-reveal-pins': screen(reveal(6, 'pins')),
    'tv-reveal-points': screen(reveal(6, 'points')),
    'tv-reveal-done': screen(reveal(6, 'done')),
    'tv-reveal-30-players': screen(reveal(30, 'done', { long: true }), FULL_HOUSE),
    'tv-final': screen(final(6)),
    'tv-final-30-players': screen(final(30), FULL_HOUSE),
  },
}

export const findScene = (name: string): Scene | undefined =>
  Object.values(SCENES).find((group) => name in group)?.[name]
