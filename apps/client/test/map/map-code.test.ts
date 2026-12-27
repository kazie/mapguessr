import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { h } from 'vue'
import { WORLD } from '@/dev/fakes.ts'

const map = () => ({ __esModule: true, default: { template: '<p>The map</p>' } })
const noMap = () => {
  throw new Error('Failed to fetch dynamically imported module')
}
const found = () => new Response('')
const notFound = () => new Response('', { status: 404 })

/** Answers every download but the map's code itself. */
let answer: (path: string) => Response
beforeEach(() => {
  vi.resetModules()
  vi.spyOn(console, 'error').mockReturnValue()
  vi.spyOn(console, 'warn').mockReturnValue()
  vi.stubGlobal('fetch', async (path: string) => answer(path))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function openMap(code: typeof map) {
  vi.doMock('@/map/GuessMap.vue', code)
  const { GuessMap } = await import('@/lib/maps.ts')
  const props = { frame: WORLD, globe: true, pin: null, circleKm: null, color: 0, disabled: false }
  return mount({ render: () => h('div', h(GuessMap, props)) })
}

describe('the code of the map', () => {
  it('shows the map once it is there', async () => {
    answer = found
    const page = await openMap(map)
    await vi.waitFor(() => expect(page.text()).toBe('The map'))
  })

  it.each([
    ['the component', noMap, found],
    ['the worker', map, notFound],
  ])('says so when %s cannot be downloaded', async (_, code, download) => {
    answer = download
    const page = await openMap(code)
    await vi.waitFor(() => expect(page.text()).toContain('The map didn’t load'))
  })

  it('says so when a download never ends, and still takes the map when it comes', async () => {
    vi.useFakeTimers()
    let finish = () => {}
    const slow = new Promise<Response>((resolve) => (finish = () => resolve(found())))
    vi.stubGlobal('fetch', () => slow)
    const page = await openMap(map)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(page.text()).toContain('The map didn’t load')

    finish()
    vi.useRealTimers()
    await vi.waitFor(() => expect(page.text()).toBe('The map'))
  })

  it('is asked for again with a new page, but only when there is a server to give one', async () => {
    answer = () => {
      throw new TypeError('Failed to fetch')
    }
    const reload = vi.spyOn(location, 'reload').mockReturnValue()
    const page = await openMap(noMap)
    await vi.waitFor(() => expect(page.text()).toContain('The map didn’t load'))

    await page.get('button').trigger('click')
    await flushPromises()
    expect(reload).not.toHaveBeenCalled()
    expect(page.get('button').attributes('disabled')).toBeUndefined()

    answer = () => Response.json({ ok: true })
    await page.get('button').trigger('click')
    await flushPromises()
    expect(reload).toHaveBeenCalledOnce()
  })
})
