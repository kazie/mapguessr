import { existsSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { compress } from 'hono/compress'

const IMMUTABLE = 'public, max-age=31536000, immutable'
const A_DAY = 'public, max-age=86400'

/** Vite puts a content hash in the names under `/assets/`. The page itself must always be the current one. */
const cacheControl = (path: string): string =>
  path === '/index.html' ? 'no-cache' : path.startsWith('/assets/') ? IMMUTABLE : A_DAY

/** Serves the built client, and its page for every address that isn't a file. */
export function staticRoute(dir: string): Hono {
  const app = new Hono()
  // The list decides what can be asked for, so no request can reach outside `dir`.
  const files = new Set(
    existsSync(dir)
      ? readdirSync(dir, { recursive: true, withFileTypes: true })
          .filter((entry) => entry.isFile())
          .map((entry) => `/${relative(dir, join(entry.parentPath, entry.name))}`)
      : [],
  )

  app.get('*', compress(), async (c, next) => {
    const asked = decoded(c.req.path)
    // A missing file has to fail: a page in its place would look like a broken font or script.
    const isPage = !/\.[^/]+$/.test(asked)
    const path = files.has(asked) ? asked : isPage && files.has('/index.html') ? '/index.html' : null
    if (path === null) return c.notFound()
    c.header('Cache-Control', cacheControl(path))
    return serveStatic({ root: dir, path })(c, next)
  })
  return app
}

function decoded(path: string): string {
  try {
    return decodeURIComponent(path)
  } catch {
    return path
  }
}
