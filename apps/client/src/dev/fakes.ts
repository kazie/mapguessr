import {
  DEFAULT_SETTINGS,
  NO_POINTS,
  placeAmong,
  type Frame,
  type PlayerView,
  type Ranked,
  type Recap,
  type RevealedQuestion,
  type RoomView,
  type RoundInfo,
  type RoundResult,
} from '@mapguessr/shared'

export const WORLD: Frame = { id: 'world', name: 'World', level: 'world', bbox: [-180, -60, 180, 80] }
export const PARIS: Frame = { id: 'paris', name: 'Paris', level: 'city', bbox: [2.2, 48.8, 2.48, 48.92] }

const TITANIC: RevealedQuestion = {
  id: 'fake-titanic',
  question: 'Where did the Titanic sink?',
  category: 'history',
  place: { qid: 'Q1', label: 'Wreck of the Titanic', lat: 41.73, lon: -49.95, radiusKm: 0 },
  explanation:
    'The ship hit an iceberg in the North Atlantic late on 14 April 1912 and sank less than three hours later, some 600 km from Newfoundland.',
  sources: [
    {
      url: 'https://example.org/titanic',
      title: 'Sinking of the Titanic',
      publisher: 'Example Encyclopedia',
      quote: 'The wreck lies in the North Atlantic.',
      accessed: '2026-12-01',
      archiveUrl: 'https://web.archive.org/web/20261201000000/https://example.org/titanic',
    },
  ],
}

const LONG: RevealedQuestion = {
  ...TITANIC,
  id: 'fake-long',
  question:
    'In Paris, an iron tower built for the World Fair of 1889 was meant to stand for twenty years and then be taken down again. It is still there, and it has become the best known building of the whole country. Where in the city does it stand?',
  category: 'landmarks',
  place: { qid: 'Q2', label: 'Eiffel Tower', lat: 48.8583, lon: 2.2945, radiusKm: 0.1 },
}

export const QUESTIONS = { short: TITANIC, long: LONG }

const NAMES = ['Anna', 'Björn', 'Chiara', 'Dev', 'Elif', 'Farid', 'Greta', 'Hugo', 'Ines', 'Jonas']
const WIDE_NAME = 'WWWWWWWWWWWWWWWWWWWWWWWW'

export function fakePlayers(count: number): PlayerView[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name:
      i === 2
        ? WIDE_NAME
        : `${NAMES[i % NAMES.length]}${i < NAMES.length ? '' : ` ${Math.floor(i / NAMES.length) + 1}`}`,
    plays: true,
    connected: i !== 4,
    score: 21_000 - i * 640 + ((i * 977) % 1500),
    color: i,
  }))
}

/** A hosted game: `hostId` runs the show without playing. */
export const hostedBy = (hostId: string, players: readonly PlayerView[]): PlayerView[] =>
  players.map((player) => ({ ...player, plays: player.id !== hostId }))

export function fakeRanking(count: number): Ranked[] {
  const players = fakePlayers(count).sort((a, b) => b.score - a.score)
  const scores = players.map(({ score }) => score)
  return players.map(({ id, name, color, score }) => ({ id, name, color, score, place: placeAmong(score, scores) }))
}

export const fakeRound = (round: Partial<RoundInfo> = {}): RoundInfo => ({
  index: 2,
  count: 10,
  double: false,
  ...round,
})

/** Everyone's pin around `question`'s place, furthest first. The fourth player has none. */
export function fakeResults(
  players: readonly { id: string }[],
  { place }: RevealedQuestion,
  spreadDeg: number,
): RoundResult[] {
  const results = players.map((player, i): RoundResult => {
    if (i === 3) return { playerId: player.id, pin: null, distanceKm: null, points: NO_POINTS }
    const angle = i * 2.4
    const share = (i + 0.4) / players.length
    const base = Math.round(5000 * Math.exp(-share * 2))
    return {
      playerId: player.id,
      pin: {
        lat: place.lat + Math.sin(angle) * share * spreadDeg,
        lon: place.lon + Math.cos(angle) * share * spreadDeg,
        circle: null,
      },
      distanceKm: share * spreadDeg * 100,
      points: { base, speed: 120, circle: i === 0 ? 1000 : 0, multiplier: 1, total: base + 120 + (i === 0 ? 1000 : 0) },
    }
  })
  return results.sort((a, b) => (b.distanceKm ?? Infinity) - (a.distanceKm ?? Infinity))
}

/** A battle seen by its host. */
export function fakeView(phase: RoomView['phase'], change: Partial<RoomView> = {}): RoomView {
  return {
    code: 'GLBE',
    now: Date.now(),
    paused: false,
    youId: 'p1',
    hostId: 'p1',
    settings: DEFAULT_SETTINGS,
    players: fakePlayers(6),
    phase,
    ...change,
  }
}

export function fakeRecap(): Recap {
  const players = fakeRanking(6)
  return {
    id: 'fake-game',
    finishedAt: '2026-12-27T20:15:00.000Z',
    players,
    rounds: [
      { question: TITANIC, frame: WORLD, double: false, results: fakeResults(players, TITANIC, 40) },
      { question: LONG, frame: PARIS, double: true, results: fakeResults(players, LONG, 0.08) },
    ],
  }
}
