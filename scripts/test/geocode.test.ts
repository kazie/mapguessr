import { afterEach, expect, it, vi } from 'vitest'
import { geocode } from '../questions/geocode.ts'
import { at, tempDir } from './fixtures.ts'

afterEach(() => vi.unstubAllGlobals())

it('asks the map once for each place, known or not, however many ask at once', async () => {
  const dir = tempDir()
  const fetched = vi.fn(async (url: URL | string) =>
    Response.json(String(url).includes('Mudville') ? [{ lat: '55.5', lon: '15', name: 'Mudville' }] : []),
  )
  vi.stubGlobal('fetch', fetched)
  const mudville = at(55.5, 15)
  const names = ['Mudville, Freedonia', 'mudville, freedonia', 'Atlantis', 'Atlantis']
  expect(await Promise.all(names.map((name) => geocode(name, dir)))).toEqual([mudville, mudville, null, null])
  expect(await geocode('Atlantis', dir)).toBeNull()
  expect(fetched).toHaveBeenCalledTimes(2)
})
