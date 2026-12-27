import { hash } from 'node:crypto'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import type { LatLon } from '@mapguessr/shared'
import { z } from 'zod'
import { SafeError } from './errors.ts'
import { saved } from './files.ts'
import { jsonFrom, politeFetch } from './http.ts'
import { oneAtATime } from './parallel.ts'
import { workDir } from './paths.ts'

const PositionSchema = z.object({ lat: z.coerce.number(), lon: z.coerce.number() })
const FoundSchema = z.array(PositionSchema)

/** OpenStreetMap's search allows one request a second. */
const PAUSE_MS = 1100

async function search(query: string): Promise<LatLon | null> {
  const parameters = new URLSearchParams({ q: query, format: 'jsonv2', limit: '1', 'accept-language': 'en' })
  const response = await politeFetch(`https://nominatim.openstreetmap.org/search?${parameters}`)
  await sleep(PAUSE_MS)
  if (!response.ok) throw new SafeError(`The map search answered HTTP ${response.status}`)
  return FoundSchema.parse(jsonFrom(response)).at(0) ?? null
}

/** The cache is read in the queue too: the same name asked for twice at once is one search. */
const searchOnce = oneAtATime(({ query, file }: { query: string; file: string }) =>
  saved(file, PositionSchema.nullable(), () => search(query)),
)

/** Where a named place is, or null when the map doesn't know it. Every answer is kept. */
export function geocode(query: string, cacheDir = join(workDir(), 'cache')): Promise<LatLon | null> {
  const key = hash('sha256', query.toLowerCase()).slice(0, 24)
  return searchOnce({ query, file: join(cacheDir, `geocode-${key}.json`) })
}
