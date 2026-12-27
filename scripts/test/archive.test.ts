import { afterEach, expect, it, vi } from 'vitest'
import { archivePage } from '../questions/archive.ts'

afterEach(() => vi.unstubAllGlobals())

const PAGE = 'https://example.org/goose'
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().replace(/\D/g, '').slice(0, 14)

function archiveOrg({ closest, saved }: { closest?: string; saved?: string }) {
  const requests: string[] = []
  vi.stubGlobal('fetch', async (url: string) => {
    requests.push(url)
    if (url.includes('/wayback/available')) {
      const snapshot = closest && { url: `http://web.archive.org/web/${closest}/${PAGE}`, timestamp: closest }
      return Response.json({ archived_snapshots: snapshot ? { closest: snapshot } : {} })
    }
    if (!saved) throw new Error('refused')
    const response = new Response('')
    Object.defineProperty(response, 'url', { value: `https://web.archive.org/web/${saved}/${PAGE}` })
    return response
  })
  return requests
}

it('uses a snapshot from the last year', async () => {
  const timestamp = daysAgo(30)
  const requests = archiveOrg({ closest: timestamp })
  expect(await archivePage(PAGE)).toBe(`https://web.archive.org/web/${timestamp}/${PAGE}`)
  expect(requests).toHaveLength(1)
})
it('takes a new one when the last is older', async () => {
  archiveOrg({ closest: daysAgo(800), saved: '20270101120000' })
  expect(await archivePage(PAGE)).toBe(`https://web.archive.org/web/20270101120000/${PAGE}`)
})
it('goes without when archive.org refuses', async () => {
  archiveOrg({})
  expect(await archivePage(PAGE)).toBeUndefined()
})
