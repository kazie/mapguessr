import type { IncomingMessage } from 'node:http'

/**
 * Tells clients apart for rate limits. Behind a proxy that is the last entry of X-Forwarded-For: the proxy added it,
 * while everything before it came from the client, who can make it up.
 */
export function clientAddress(request: IncomingMessage, trustProxy: boolean): string {
  const forwarded = trustProxy ? [request.headers['x-forwarded-for'] ?? []].flat().join(',').split(',').at(-1) : ''
  return forwarded?.trim() || (request.socket.remoteAddress ?? 'unknown')
}

export interface RateLimit {
  max: number
  windowMs: number
}

/** Returns a function that says whether this client may go ahead. Counts per fixed window. */
export function rateLimiter({ max, windowMs }: RateLimit): (client: string) => boolean {
  const counts = new Map<string, number>()
  let windowEnds = 0
  return (client) => {
    const now = Date.now()
    if (now >= windowEnds) {
      counts.clear()
      windowEnds = now + windowMs
    }
    const count = (counts.get(client) ?? 0) + 1
    counts.set(client, count)
    return count <= max
  }
}
