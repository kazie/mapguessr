import type { LatLon, PlayerView, RoundResult } from '@mapguessr/shared'

export interface RevealPin extends LatLon {
  id: string
  name: string
  color: number
  distanceKm: number
}

/** The pins to draw, in the order of `results`: furthest first. */
export function revealPins(
  results: readonly RoundResult[],
  players: readonly Pick<PlayerView, 'id' | 'name' | 'color'>[],
): RevealPin[] {
  const playerOf = new Map(players.map((player) => [player.id, player]))
  return results.flatMap(({ playerId, pin, distanceKm }) => {
    const player = playerOf.get(playerId)
    if (!player || !pin || distanceKm === null) return []
    const { id, name, color } = player
    return [{ id, name, color, distanceKm, lat: pin.lat, lon: pin.lon }]
  })
}
