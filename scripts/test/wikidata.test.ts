import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchPlaceFacts, searchItems } from '../questions/wikidata.ts'
import { at, tempDir } from './fixtures.ts'

const item = (id: string) => ({ rank: 'normal', mainsnak: { datavalue: { value: { id } } } })
const position = (latitude: number, longitude: number, { rank = 'normal', globe = 'Q2' } = {}) => ({
  rank,
  mainsnak: { datavalue: { value: { latitude, longitude, globe: `http://www.wikidata.org/entity/${globe}` } } },
})

const silo = {
  labels: { en: { value: 'Leaning Silo' }, de: { value: 'Schiefes Silo' } },
  descriptions: { en: { value: 'a silo' } },
  aliases: { en: [{ value: 'Tilted Silo' }] },
  claims: {
    P31: [item('Q11')],
    P17: [{ ...item('Q12'), qualifiers: { P582: [] } }, item('Q13')],
    P131: [item('Q14')],
    P2046: [
      {
        rank: 'normal',
        mainsnak: { datavalue: { value: { amount: '+5', unit: 'http://www.wikidata.org/entity/Q35852' } } },
      },
    ],
    P625: [position(55, 15)],
  },
  sitelinks: { enwiki: { title: 'Leaning Silo' }, dewiki: { title: 'Schiefes Silo' } },
}
const named = (value: string, claims = {}) => ({ labels: { en: { value } }, claims })

let cacheDir: string
let requests: string[]
let entities: Record<string, unknown>
let articles: Record<string, unknown>

beforeEach(() => {
  cacheDir = tempDir()
  requests = []
  entities = {
    Q1: silo,
    Q11: named('silo'),
    Q12: named('Old Empire'),
    Q13: named('Freedonia', { P30: [item('Q46')] }),
    Q14: named('Mudville'),
    Q404: { missing: '' },
  }
  articles = {
    'en.wikipedia.org': {},
    'de.wikipedia.org': { coordinates: [at(55.001, 15)] },
  }
  vi.stubGlobal('fetch', async (address: string) => {
    requests.push(address)
    const { host, searchParams } = new URL(address)
    if (host !== 'www.wikidata.org') return Response.json({ query: { pages: [articles[host]] } })
    if (searchParams.get('action') === 'wbsearchentities') return Response.json({ search: [] })
    if (searchParams.get('action') === 'query') return Response.json({ query: { search: [{ title: 'Q1' }] } })
    const ids = searchParams.get('ids')?.split('|') ?? []
    return Response.json({ entities: Object.fromEntries(ids.map((id) => [id, entities[id]])) })
  })
})
afterEach(() => vi.unstubAllGlobals())
const fetchFacts = (qid: string) => fetchPlaceFacts(qid, cacheDir)

describe('fetchPlaceFacts', () => {
  it('collects names, surroundings and both positions', async () => {
    expect(await fetchFacts('Q1')).toEqual({
      qid: 'Q1',
      label: 'Leaning Silo',
      description: 'a silo',
      names: ['Leaning Silo', 'Tilted Silo'],
      localNames: ['Leaning Silo', 'Schiefes Silo'],
      kinds: ['silo'],
      within: ['Mudville'],
      countries: [{ qid: 'Q13', label: 'Freedonia' }],
      continents: ['Q46'],
      hasPopulation: false,
      areaKm2: 0.05,
      coordinates: [at(55, 15)],
      article: { url: 'https://de.wikipedia.org/wiki/Schiefes_Silo', coordinate: at(55.001, 15) },
    })
  })
  it.each([
    ['the preferred one', [position(1, 1), position(2, 2, { rank: 'preferred' })], [at(2, 2)]],
    ['none on another planet', [position(3, 3, { globe: 'Q405' })], []],
  ])('of several positions it takes %s', async (_, P625, expected) => {
    entities.Q1 = { ...silo, claims: { P625 } }
    expect((await fetchFacts('Q1'))?.coordinates).toEqual(expected)
  })
  it('looks for no article when the item has no position', async () => {
    entities.Q1 = { ...silo, claims: {} }
    expect(await fetchFacts('Q1')).toMatchObject({ coordinates: [], article: null })
    expect(requests.join()).not.toContain('wikipedia.org')
  })
  it('asks for nothing twice', async () => {
    await fetchFacts('Q1')
    const before = requests.length
    await fetchFacts('Q1')
    expect(requests).toHaveLength(before)
    entities.Q2 = { ...silo, claims: { P17: [item('Q13')] } }
    await fetchFacts('Q2')
    expect(requests.slice(before).join()).not.toContain('Q13')
  })
  it('has nothing for an unknown item', async () => expect(await fetchFacts('Q404')).toBeNull())
})

it('searchItems falls back to a full text search', async () => {
  expect(await searchItems('silo that leans')).toEqual([{ qid: 'Q1', label: 'Leaning Silo', description: 'a silo' }])
})
