import type { HttpBindings } from '@hono/node-server'
import { DISPUTE_MAX, DISPUTE_MIN, DisputeSchema } from '@mapguessr/shared'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { createMiddleware } from 'hono/factory'
import { secureHeaders } from 'hono/secure-headers'
import { clientAddress, rateLimiter, type RateLimit } from './clients.ts'
import type { DB } from './db.ts'
import { loadGameJson } from './games.ts'
import { hashKey } from './keys.ts'
import { addDispute, hasSeen } from './questions.ts'
import type { Rooms } from './rooms.ts'
import { staticRoute } from './static.ts'
import { tilesRoute } from './tiles.ts'

/** A whole office can share one address, so these only stop abuse. */
const LIMITS = {
  /** Also keeps people from trying all room codes. */
  roomLookups: { max: 200, windowMs: 60_000 },
  /** Two browsers can take a question out of play, and one person can have two browsers. */
  disputes: { max: 12, windowMs: 60 * 60_000 },
} as const satisfies Record<string, RateLimit>

interface Env {
  Bindings: HttpBindings
}

export interface AppDeps {
  db: DB
  rooms: Rooms
  tilesDir: string
  clientDir: string
  trustProxy: boolean
}

export function createApp({ db, rooms, tilesDir, clientDir, trustProxy }: AppDeps) {
  const app = new Hono<Env>()

  const limited = (limit: RateLimit) => {
    const allowed = rateLimiter(limit)
    return createMiddleware<Env>(async (c, next) => {
      if (allowed(clientAddress(c.env.incoming, trustProxy))) return next()
      return c.json({ error: 'Too many requests. Wait a moment and try again.' }, 429)
    })
  }

  app.use(
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        // MapLibre starts its workers from a blob and reads images as blobs.
        workerSrc: ["'self'", 'blob:'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        // Vue and MapLibre set style attributes.
        styleSrc: ["'self'", "'unsafe-inline'"],
        objectSrc: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
      xFrameOptions: 'DENY',
      // The proxy in front does TLS, so this is its decision.
      strictTransportSecurity: false,
    }),
  )

  app.use('/api/*', bodyLimit({ maxSize: 4096 }))

  app.get('/api/health', (c) => c.json({ ok: true }))

  app.post('/api/rooms', (c) => {
    const room = rooms.create(clientAddress(c.env.incoming, trustProxy))
    return room ? c.json({ code: room.code }, 201) : c.json({ error: 'Too many games are open. Try again later.' }, 503)
  })

  app.get('/api/rooms/:code', limited(LIMITS.roomLookups), (c) =>
    c.json({ exists: rooms.get(c.req.param('code')) !== undefined }),
  )

  app.get('/api/games/:id', (c) => {
    const recap = loadGameJson(db, c.req.param('id'))
    return recap
      ? c.body(recap, 200, { 'Content-Type': 'application/json' })
      : c.json({ error: 'Game not found.' }, 404)
  })

  app.post('/api/questions/:id/disputes', limited(LIMITS.disputes), async (c) => {
    const body = DisputeSchema.safeParse(await c.req.json().catch(() => null))
    if (!body.success)
      return c.json({ error: `Say what is wrong in ${DISPUTE_MIN} to ${DISPUTE_MAX} characters.` }, 400)
    const id = c.req.param('id')
    const key = hashKey(body.data.key)
    // The same answer for an unknown question, so that nobody can find out which ones exist.
    if (!hasSeen(db, key, id)) return c.json({ error: 'You can only report a question you have been asked.' }, 403)
    addDispute(db, id, key, body.data.message)
    return c.json({ ok: true })
  })

  app.all('/api/*', (c) => c.json({ error: 'Not found.' }, 404))
  app.route('/', tilesRoute(tilesDir))
  app.route('/', staticRoute(clientDir))
  return app
}
