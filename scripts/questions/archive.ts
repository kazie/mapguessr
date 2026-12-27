import { z } from 'zod'
import { jsonFrom, politeFetch } from './http.ts'

const RECENT_MS = 365 * 24 * 60 * 60 * 1000
const SNAPSHOT = /\/web\/(\d{14})\//
const SAVE_TIMEOUT_MS = 90_000

const AvailableSchema = z.object({
  archived_snapshots: z.object({ closest: z.object({ url: z.string(), timestamp: z.string() }).optional() }),
})

const snapshotTime = (timestamp: string): number =>
  Date.parse(timestamp.replace(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/, '$1-$2-$3T$4:$5:$6Z'))

async function findRecent(url: string): Promise<string | undefined> {
  const response = await politeFetch(`https://archive.org/wayback/available?url=${encodeURIComponent(url)}`)
  const { closest } = AvailableSchema.parse(jsonFrom(response)).archived_snapshots
  if (!closest || Date.now() - snapshotTime(closest.timestamp) > RECENT_MS) return undefined
  return closest.url.replace(/^http:/, 'https:')
}

async function saveNow(url: string): Promise<string | undefined> {
  const response = await politeFetch(`https://web.archive.org/save/${url}`, {
    timeoutMs: SAVE_TIMEOUT_MS,
    retryDelaysMs: [],
  })
  const timestamp = SNAPSHOT.exec(response.url)?.[1]
  return timestamp && `https://web.archive.org/web/${timestamp}/${url}`
}

/** A snapshot of the page, taken now if there is no recent one. Undefined when archive.org doesn't cooperate. */
export async function archivePage(url: string): Promise<string | undefined> {
  try {
    return (await findRecent(url)) ?? (await saveNow(url))
  } catch {
    return undefined
  }
}
