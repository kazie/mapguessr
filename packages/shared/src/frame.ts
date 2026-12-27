import { greatCircleKm, type Bbox } from './geo.ts'
import type { Frame } from './schemas.ts'

export const FRAME_LEVELS = ['world', 'continent', 'country', 'city'] as const

export const WORLD_DECAY_KM = 2000

/** The distance at which a guess keeps about 37% of its points: a tenth of the frame's diagonal. */
export function decayKm({ level, bbox }: Pick<Frame, 'level' | 'bbox'>): number {
  if (level === 'world') return WORLD_DECAY_KM
  return diagonalKm(bbox) / 10
}

function diagonalKm([west, south, east, north]: Bbox): number {
  return greatCircleKm({ lat: south, lon: west }, { lat: north, lon: east })
}

/** The map file a frame is drawn from. World and continent frames share the low-zoom world file. */
export const tilesetOf = ({ id, level }: Pick<Frame, 'id' | 'level'>): string =>
  level === 'world' || level === 'continent' ? 'world' : id
