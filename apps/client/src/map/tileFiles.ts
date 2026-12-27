import { FetchSource, PMTiles, Protocol, ResolvedValueCache, type RangeResponse } from 'pmtiles'

/** Reads `pmtiles://` addresses for MapLibre. */
export const tileFiles = new Protocol()

/** The address of a map file for a source in a style. */
export function tileFileUrl(tileset: string): string {
  const url = `${location.origin}/tiles/${tileset}.pmtiles`
  if (!tileFiles.get(url)) tileFiles.add(openTileFile(url))
  return `pmtiles://${url}`
}

export function openTileFile(url: string): PMTiles {
  const file = new RememberingSource(url)
  // Sends `cache: 'no-store'`, on every system. Chromium's disk cache cuts answers short when two tiles with the same
  // content, such as empty sea, load at the same time as the bytes next to them.
  file.chromeWindowsNoCache = true
  // The default cache also keeps failures, so one lost connection would break the map until the page reloads.
  return new PMTiles(file, new ResolvedValueCache())
}

/** Some 10 MB, which is more than the two maps of one question need on a TV. */
const MAX_RANGES = 120
const ranges = new Map<string, RangeResponse>()

/** Keeps the tiles it has read, still compressed, because a reveal shows much the same ones as its question did. */
class RememberingSource extends FetchSource {
  override async getBytes(...request: Parameters<FetchSource['getBytes']>): Promise<RangeResponse> {
    const [offset, length, , etag] = request
    // Only the file's header is asked for without a version. It has to come from the server, to tell a new file.
    if (!etag) return super.getBytes(...request)
    const key = [this.url, etag, offset, length].join(' ')
    const range = ranges.get(key) ?? (await super.getBytes(...request))
    ranges.set(key, range)
    const [oldest] = ranges.keys()
    if (oldest !== undefined && ranges.size > MAX_RANGES) ranges.delete(oldest)
    return range
  }
}
