import { afterEach, describe, expect, it, vi } from 'vitest'
import { openTileFile } from '@/map/tileFiles.ts'

afterEach(() => vi.unstubAllGlobals())

function serve(answer: () => Response) {
  const fetched = vi.fn<typeof fetch>(async () => answer())
  vi.stubGlobal('fetch', fetched)
  return fetched
}
const lost = () => new Response(null, { status: 502 })
const found = () => new Response('tile', { status: 206, headers: { ETag: '"v1"' } })

describe('openTileFile', () => {
  it('asks the server again after a failure, and never the browser cache', async () => {
    const fetched = serve(lost)
    const file = openTileFile('http://localhost/tiles/world.pmtiles')

    await expect(file.getHeader()).rejects.toThrow('502')
    await expect(file.getHeader()).rejects.toThrow('502')

    expect(fetched).toHaveBeenCalledTimes(2)
    for (const [, init] of fetched.mock.calls) expect(init?.cache).toBe('no-store')
  })

  it('fetches a tile once, however often it is shown', async () => {
    const { source } = openTileFile('http://localhost/tiles/paris.pmtiles')
    const readTile = (offset: number) => source.getBytes(offset, 4, undefined, '"v1"')

    serve(lost)
    await expect(readTile(100)).rejects.toThrow('502')
    const fetched = serve(found)
    const first = await readTile(100)
    expect(await readTile(100)).toEqual(first)
    expect(fetched).toHaveBeenCalledTimes(1)
    await readTile(200)
    expect(fetched).toHaveBeenCalledTimes(2)
  })

  it('asks for the header each time, to notice that the file is a new one', async () => {
    const { source } = openTileFile('http://localhost/tiles/oslo.pmtiles')
    const fetched = serve(found)
    await source.getBytes(0, 4)
    await source.getBytes(0, 4)
    expect(fetched).toHaveBeenCalledTimes(2)
  })
})
