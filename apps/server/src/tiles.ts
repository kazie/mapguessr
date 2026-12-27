import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { Hono } from 'hono'

const TILESET_FILE = /^[a-z0-9]+(?:-[a-z0-9]+)*\.pmtiles$/

/** Inclusive on both ends, as in the HTTP header. */
interface ByteRange {
  start: number
  end: number
}

/**
 * Reads a `Range` header. `whole` also covers what a server may ignore: other units, several ranges, nonsense.
 * https://www.rfc-editor.org/rfc/rfc9110#section-14.2
 */
export function parseRange(header: string | undefined, size: number): ByteRange | 'whole' | 'unsatisfiable' {
  const [, first, last] = /^bytes=(\d*)-(\d*)$/.exec(header ?? '') ?? []
  if (first === undefined || last === undefined || first + last === '') return 'whole'
  if (first === '') {
    const suffix = Number(last)
    return suffix ? { start: Math.max(0, size - suffix), end: size - 1 } : 'unsatisfiable'
  }
  const start = Number(first)
  if (last !== '' && Number(last) < start) return 'whole'
  if (start >= size) return 'unsatisfiable'
  return { start, end: last === '' ? size - 1 : Math.min(Number(last), size - 1) }
}

const etagMatches = (header: string | undefined, etag: string): boolean =>
  header === '*' || !!header?.split(',').some((tag) => tag.trim().replace(/^W\//, '') === etag)

/** Serves the map files in `dir`. The browser reads small parts of each file with range requests. */
export function tilesRoute(dir: string): Hono {
  const app = new Hono()

  // Hono answers HEAD from the GET handler and drops the body.
  app.get('/tiles/:file', async (c) => {
    const file = c.req.param('file')
    if (!TILESET_FILE.test(file)) return c.notFound()
    const path = join(dir, file)
    const info = await stat(path).catch(() => null)
    if (!info?.isFile() || !info.size) return c.notFound()

    const etag = `"${info.size.toString(36)}-${Math.trunc(info.mtimeMs).toString(36)}"`
    c.header('ETag', etag)
    c.header('Accept-Ranges', 'bytes')
    c.header('Cache-Control', 'public, max-age=86400')
    if (etagMatches(c.req.header('If-None-Match'), etag)) return c.body(null, 304)

    const ifRange = c.req.header('If-Range')
    const range = parseRange(ifRange && ifRange !== etag ? undefined : c.req.header('Range'), info.size)
    if (range === 'unsatisfiable') {
      c.header('Content-Range', `bytes */${info.size}`)
      return c.body(null, 416)
    }

    const { start, end } = range === 'whole' ? { start: 0, end: info.size - 1 } : range
    c.header('Content-Type', 'application/vnd.pmtiles')
    c.header('Content-Length', String(end - start + 1))
    if (range !== 'whole') c.header('Content-Range', `bytes ${start}-${end}/${info.size}`)
    const status = range === 'whole' ? 200 : 206
    if (c.req.method === 'HEAD') return c.body(null, status)
    return c.body(Readable.toWeb(createReadStream(path, { start, end })), status)
  })

  return app
}
