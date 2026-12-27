import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { jsonFrom, politeFetch } from '../questions/http.ts'

let waited: number[]
vi.mock('node:timers/promises', () => ({ setTimeout: async (ms: number) => void waited.push(ms) }))
beforeEach(() => (waited = []))
afterEach(() => vi.unstubAllGlobals())

function answers(...responses: (Response | Error)[]) {
  vi.stubGlobal('fetch', async () => {
    const next = responses.shift()
    if (!next) throw new Error('asked too often')
    if (next instanceof Error) throw next
    return next
  })
}
const busy = (seconds: number) => new Response('', { status: 429, headers: { 'retry-after': String(seconds) } })
const get = () => politeFetch('https://example.org', { retryDelaysMs: [10, 20] })

it('waits as long as the site asks, however often', async () => {
  answers(busy(30), busy(40), busy(50), new Response('ok'))
  expect(new TextDecoder().decode((await get()).body)).toBe('ok')
  expect(waited.map((ms) => Math.floor(ms / 10_000))).toEqual([3, 4, 5])
})
it('tries again after a failure, a few times', async () => {
  answers(new Error('offline'), new Response('', { status: 503 }), new Response('ok'))
  expect((await get()).status).toBe(200)
  expect(waited).toEqual([10, 20])
})
it('tries again when the connection drops halfway', async () => {
  const broken = new ReadableStream({ start: (controller) => controller.error(new Error('dropped')) })
  answers(new Response(broken), Response.json({ goose: 1 }))
  expect(jsonFrom(await get())).toEqual({ goose: 1 })
  expect(waited).toEqual([10])
})
it('gives back the last answer when a site keeps failing, and throws when there is none', async () => {
  answers(...[1, 2, 3].map(() => new Response('', { status: 500 })))
  expect((await get()).status).toBe(500)
  answers(...[1, 2, 3].map(() => new Error('offline')))
  await expect(get()).rejects.toThrow('offline')
})
it('takes a refusal for an answer', async () => {
  answers(new Response('', { status: 404 }))
  expect((await get()).status).toBe(404)
  expect(waited).toEqual([])
})
