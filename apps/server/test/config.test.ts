import { describe, expect, it } from 'vitest'
import { configFrom } from '../src/config.ts'

describe('the environment', () => {
  it('has a default for everything, also for values left empty as in .env.example', () => {
    const defaults = configFrom({})
    expect(defaults).toMatchObject({ port: 3000, fake: false, trustProxy: false, waitScale: 1 })
    expect(defaults.dbPath).toMatch(/\/data\/mapguessr\.db$/)
    expect(configFrom({ MAPGUESSR_DB: '', PORT: '' })).toEqual(defaults)
  })

  it('is read', () => {
    const variables = { PORT: '3182', MAPGUESSR_FAKE: '1', MAPGUESSR_TRUST_PROXY: '1', MAPGUESSR_TIME_SCALE: '0.1' }
    expect(configFrom(variables)).toMatchObject({ port: 3182, fake: true, trustProxy: true, waitScale: 0.1 })
  })

  it('names files from the project folder, whatever folder a command runs in', () => {
    const { dbPath, tilesDir } = configFrom({ MAPGUESSR_DB: 'data/mapguessr.db', MAPGUESSR_TILES: '/srv/tiles' })
    expect(dbPath).toBe(configFrom({}).dbPath)
    expect(tilesDir).toBe('/srv/tiles')
  })

  it('is refused when it makes no sense', () => {
    for (const variables of [{ PORT: 'http' }, { MAPGUESSR_FAKE: 'yes' }, { MAPGUESSR_TIME_SCALE: '0' }])
      expect(() => configFrom(variables)).toThrow()
  })
})
