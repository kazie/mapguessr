import { setTimeout as sleep } from 'node:timers/promises'

/** Generic on purpose: it says what the client is, never who runs it. */
const USER_AGENT = 'mapguessr-question-tools/1.0'
const TIMEOUT_MS = 30_000
const RETRY_DELAYS_MS = [1_000, 5_000, 20_000]
/** A site that says when to come back is only busy, so it gets more patience than one that fails. */
const MAX_WAITS = 8
const LONGEST_WAIT_MS = 120_000
/** Spreads out the processes that wait for the same moment. */
const JITTER_MS = 5_000

interface FetchOptions {
  timeoutMs?: number
  retryDelaysMs?: readonly number[]
}

function askedToWaitMs(response: Answer): number | undefined {
  const seconds = Number(response.headers.get('retry-after'))
  if (response.status !== 429 || !(seconds > 0)) return undefined
  return Math.min(seconds * 1000, LONGEST_WAIT_MS) + Math.random() * JITTER_MS
}

export interface Answer extends Pick<Response, 'ok' | 'status' | 'url' | 'headers'> {
  body: Uint8Array
}

export const jsonFrom = ({ body }: Answer): unknown => JSON.parse(new TextDecoder().decode(body))

/** Reads the body too: a connection can also drop halfway. */
async function attempt(url: string, timeoutMs: number): Promise<Answer | Error> {
  try {
    const response = await fetch(url, {
      headers: { 'user-agent': USER_AGENT },
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    })
    const { ok, status, headers } = response
    return { ok, status, url: response.url, headers, body: new Uint8Array(await response.arrayBuffer()) }
  } catch (error) {
    return error instanceof Error ? error : new Error(String(error))
  }
}

/**
 * A GET that waits when a site asks for it and tries again when a site fails. Returns the last answer, whatever its
 * status. Wikimedia allows clients without contact details 10 API requests a minute, so waiting is normal.
 */
export async function politeFetch(
  url: string,
  { timeoutMs = TIMEOUT_MS, retryDelaysMs = RETRY_DELAYS_MS }: FetchOptions = {},
): Promise<Answer> {
  const retryDelays = retryDelaysMs.values()
  let waits = 0
  for (;;) {
    const result = await attempt(url, timeoutMs)
    const failed = result instanceof Error || result.status === 429 || result.status >= 500
    const wait = result instanceof Error || waits === MAX_WAITS ? undefined : askedToWaitMs(result)
    if (wait !== undefined) waits++
    const delay = wait ?? (failed ? retryDelays.next().value : undefined)
    if (delay === undefined) {
      if (result instanceof Error) throw result
      return result
    }
    await sleep(delay)
  }
}
