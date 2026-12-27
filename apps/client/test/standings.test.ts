import { NO_POINTS, type PlayerView, type RoundResult } from '@mapguessr/shared'
import { describe, expect, it } from 'vitest'
import { waitingFor } from '@/lib/guessing.ts'
import { onlyScoreLine } from '@/lib/finalRanking.ts'
import { byRank, standings } from '@/lib/standings.ts'

const player = (id: string, score = 0, connected = true): PlayerView => ({
  id,
  name: id,
  plays: true,
  score,
  connected,
  color: 0,
})
const earned = (playerId: string, total: number): RoundResult => ({
  playerId,
  pin: null,
  distanceKm: null,
  points: { ...NO_POINTS, base: total, total },
})

describe('standings', () => {
  it('compare the ranking before the round with the one after it', () => {
    const all = standings([player('a', 5000), player('b', 6000)], [earned('b', 4000), earned('a', 100)])
    expect(byRank(all, 'before').map(({ player, before }) => [player.id, before])).toEqual([
      ['a', { score: 4900, place: 1 }],
      ['b', { score: 2000, place: 2 }],
    ])
    expect(byRank(all, 'after').map(({ player, after }) => [player.id, after])).toEqual([
      ['b', { score: 6000, place: 1 }],
      ['a', { score: 5000, place: 2 }],
    ])
  })

  it('show who gained and lost places, but not after the first round', () => {
    const climbed = (players: PlayerView[], results: RoundResult[]) =>
      standings(players, results).map((row) => row.climbed)
    expect(climbed([player('a', 5000), player('b', 6000)], [earned('b', 4000)])).toEqual([-1, 1])
    expect(climbed([player('a', 100), player('b', 200)], [earned('a', 100), earned('b', 200)])).toEqual([0, 0])
  })

  it('give equal scores the same place and skip the next one', () => {
    const places = standings([player('a', 10), player('b', 10), player('c', 5)], []).map(({ after }) => after.place)
    expect(places).toEqual([1, 1, 3])
  })

  it('keep the score of someone who sat the round out', () => {
    const [away] = standings([player('a', 700)], [])
    expect(away).toMatchObject({ result: undefined, before: { score: 700 }, after: { score: 700 } })
  })
})

describe('the score of the only player', () => {
  const row = { id: 'anna', name: 'Anna', color: 0, score: 12_345, place: 1 }

  it('is yours only when you are that player, not when you host or came too late', () => {
    expect(onlyScoreLine(row, 'anna')).toBe('You scored 12,345 points.')
    expect(onlyScoreLine(row, 'kim')).toBe('Anna scored 12,345 points.')
    expect(onlyScoreLine(row, null)).toBe('Anna scored 12,345 points.')
  })
})

describe('who the round waits for', () => {
  const players = ['Anna', 'Bo', 'Cy', 'Di', 'Ed'].map((name) => player(name))
  const playingIds = players.map(({ id }) => id)

  it('counts when many are left and names them when few are', () => {
    expect(waitingFor({ players, youId: null }, { playingIds, lockedIds: ['Bo'] })).toBe('1 of 5 have locked in')
    expect(waitingFor({ players, youId: null }, { playingIds, lockedIds: ['Bo', 'Cy', 'Di'] })).toBe(
      'Waiting for Anna and Ed',
    )
    expect(waitingFor({ players, youId: null }, { playingIds, lockedIds: playingIds })).toBe('Everyone has locked in')
  })

  it('says you to you, after the others', () => {
    const room = { players, youId: 'Anna' }
    expect(waitingFor(room, { playingIds, lockedIds: ['Bo', 'Cy', 'Di'] })).toBe('Waiting for Ed and you')
    expect(waitingFor(room, { playingIds, lockedIds: ['Bo', 'Cy', 'Di', 'Ed'] })).toBe('Waiting for you')
  })

  it('leaves out late joiners and whoever is away', () => {
    const room = [player('Anna'), player('Bo', 0, false), player('Late')]
    expect(waitingFor({ players: room, youId: null }, { playingIds: ['Anna', 'Bo'], lockedIds: [] })).toBe(
      'Waiting for Anna',
    )
  })
})
