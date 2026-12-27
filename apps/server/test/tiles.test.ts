import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { tilesRoute } from '../src/tiles.ts'

const root = mkdtempSync(join(tmpdir(), 'mapguessr-tiles-'))
const app = tilesRoute(join(root, 'tiles'))
const get = (path: string, headers: Record<string, string> = {}, method = 'GET') =>
  app.request(path, { method, headers })

beforeAll(() => {
  mkdirSync(join(root, 'tiles', 'folder.pmtiles'), { recursive: true })
  writeFileSync(join(root, 'tiles', 'new-york.pmtiles'), '0123456789')
  writeFileSync(join(root, 'tiles', 'empty.pmtiles'), '')
  writeFileSync(join(root, 'secret.pmtiles'), 'secret')
})
afterAll(() => rmSync(root, { recursive: true }))

describe('whole files', () => {
  it('sends the file and says that ranges work', async () => {
    const res = await get('/tiles/new-york.pmtiles')
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('0123456789')
    expect(res.headers.get('accept-ranges')).toBe('bytes')
    expect(res.headers.get('content-length')).toBe('10')
  })

  it('answers HEAD with the headers only', async () => {
    const res = await get('/tiles/new-york.pmtiles', {}, 'HEAD')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-length')).toBe('10')
    expect(await res.text()).toBe('')
  })
})

describe('ranges', () => {
  it.each([
    ['bytes=2-4', '234', 'bytes 2-4/10'],
    ['bytes=7-', '789', 'bytes 7-9/10'],
    ['bytes=-3', '789', 'bytes 7-9/10'],
    ['bytes=-99', '0123456789', 'bytes 0-9/10'],
    ['bytes=8-99', '89', 'bytes 8-9/10'],
    ['bytes=0-0', '0', 'bytes 0-0/10'],
  ])('%s', async (range, body, contentRange) => {
    const res = await get('/tiles/new-york.pmtiles', { range })
    expect(res.status).toBe(206)
    expect(await res.text()).toBe(body)
    expect(res.headers.get('content-range')).toBe(contentRange)
    expect(res.headers.get('content-length')).toBe(String(body.length))
  })

  it.each(['bytes=10-', 'bytes=50-60', 'bytes=-0'])('refuses %s, which is outside the file', async (range) => {
    const res = await get('/tiles/new-york.pmtiles', { range })
    expect(res.status).toBe(416)
    expect(res.headers.get('content-range')).toBe('bytes */10')
  })

  it.each(['bytes=5-2', 'bytes=0-1,3-4', 'pages=1-2', 'bytes=-'])('ignores %s and sends everything', async (range) => {
    const res = await get('/tiles/new-york.pmtiles', { range })
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('0123456789')
  })
})

describe('caching', () => {
  it('answers 304 when the browser has the file already', async () => {
    const etag = (await get('/tiles/new-york.pmtiles')).headers.get('etag') ?? ''
    expect((await get('/tiles/new-york.pmtiles', { 'if-none-match': etag })).status).toBe(304)
    expect((await get('/tiles/new-york.pmtiles', { 'if-none-match': '"older"' })).status).toBe(200)
  })

  it('sends the whole file when it changed since the browser read a part of it', async () => {
    const res = await get('/tiles/new-york.pmtiles', { range: 'bytes=2-4', 'if-range': '"older"' })
    expect(res.status).toBe(200)
  })
})

describe('what is not a map file', () => {
  it.each([
    '/tiles/atlantis.pmtiles',
    '/tiles/folder.pmtiles',
    '/tiles/empty.pmtiles',
    '/tiles/new-york.txt',
    '/tiles/..%2Fsecret.pmtiles',
    '/tiles/%2e%2e%2fsecret.pmtiles',
    '/tiles/../secret.pmtiles',
  ])('404 for %s', async (path) => {
    expect((await get(path)).status).toBe(404)
  })
})
