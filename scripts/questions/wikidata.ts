import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { greatCircleKm, type LatLon } from '@mapguessr/shared'
import { z } from 'zod'
import { SafeError } from './errors.ts'
import { saved } from './files.ts'
import { jsonFrom, politeFetch } from './http.ts'
import { workDir } from './paths.ts'

const CoordinateSchema = z.object({ lat: z.number(), lon: z.number() })

/** What the checks need to know about a place. Everything here comes from Wikidata and Wikipedia. */
const PlaceFactsSchema = z.object({
  qid: z.string(),
  label: z.string(),
  description: z.string(),
  /** English label, aliases and article title. */
  names: z.array(z.string()),
  /** Its label in every language, for finding it on a page. */
  localNames: z.array(z.string()),
  /** Labels of what it is an instance of. */
  kinds: z.array(z.string()),
  /** Labels of what it lies directly in. */
  within: z.array(z.string()),
  countries: z.array(z.object({ qid: z.string(), label: z.string() })),
  /** Continents of the item and its countries. */
  continents: z.array(z.string()),
  /** Towns, regions and countries have one; buildings and events don't. */
  hasPopulation: z.boolean(),
  areaKm2: z.number().nullable(),
  /** On Earth, best rank first. */
  coordinates: z.array(CoordinateSchema),
  /** Null when no linked Wikipedia article has coordinates of its own. */
  article: z.object({ url: z.string(), coordinate: CoordinateSchema }).nullable(),
})
export type PlaceFacts = z.infer<typeof PlaceFactsSchema>

const P = {
  instanceOf: 'P31',
  country: 'P17',
  continent: 'P30',
  within: 'P131',
  location: 'P276',
  coordinate: 'P625',
  population: 'P1082',
  area: 'P2046',
  endTime: 'P582',
} as const

const MOST_ITEMS_PER_REQUEST = 50
const WIKIDATA = 'www.wikidata.org'
const EARTH = 'http://www.wikidata.org/entity/Q2'
const KM2_PER_UNIT: Record<string, number> = {
  'http://www.wikidata.org/entity/Q712226': 1,
  'http://www.wikidata.org/entity/Q25343': 1e-6,
  'http://www.wikidata.org/entity/Q35852': 0.01,
}

const ClaimSchema = z.object({
  rank: z.enum(['preferred', 'normal', 'deprecated']),
  mainsnak: z.object({ datavalue: z.object({ value: z.unknown() }).optional() }),
  qualifiers: z.record(z.string(), z.unknown()).optional(),
})
const TextSchema = z.object({ value: z.string() })
const EntitySchema = z.object({
  /** Only there for an unknown id. */
  missing: z.unknown().optional(),
  labels: z.record(z.string(), TextSchema).default({}),
  descriptions: z.record(z.string(), TextSchema).default({}),
  aliases: z.record(z.string(), z.array(TextSchema)).default({}),
  claims: z.record(z.string(), z.array(ClaimSchema)).default({}),
  sitelinks: z.record(z.string(), z.object({ title: z.string() })).default({}),
})
type Entity = z.infer<typeof EntitySchema>
type Claim = z.infer<typeof ClaimSchema>

const ItemValueSchema = z.object({ id: z.string() })
const CoordinateValueSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  globe: z.literal(EARTH),
})
const QuantityValueSchema = z.object({ amount: z.coerce.number(), unit: z.string() })

async function getJson(host: string, params: Record<string, string>): Promise<unknown> {
  const query = new URLSearchParams({ format: 'json', formatversion: '2', ...params })
  const response = await politeFetch(`https://${host}/w/api.php?${query}`)
  if (!response.ok) throw new SafeError(`${host} answered HTTP ${response.status}`)
  return jsonFrom(response)
}

const FoundSchema = z.object({ id: z.string(), label: z.string().default(''), description: z.string().default('') })
const PrefixSearchSchema = z.object({ search: z.array(FoundSchema) })
const TextSearchSchema = z.object({ query: z.object({ search: z.array(z.object({ title: z.string() })) }) })
const MOST_RESULTS = '8'

type FoundItem = Pick<PlaceFacts, 'qid' | 'label' | 'description'>

/** By the start of a name first, as people type it, and by any words in the item when that finds nothing. */
export async function searchItems(words: string): Promise<FoundItem[]> {
  const named = await getJson(WIKIDATA, {
    action: 'wbsearchentities',
    search: words,
    language: 'en',
    type: 'item',
    limit: MOST_RESULTS,
  })
  const { search } = PrefixSearchSchema.parse(named)
  if (search.length) return search.map(({ id, ...item }) => ({ qid: id, ...item }))

  const found = await getJson(WIKIDATA, { action: 'query', list: 'search', srsearch: words, srlimit: MOST_RESULTS })
  const qids = TextSearchSchema.parse(found).query.search.map(({ title }) => title)
  const entities = await getEntities(qids, 'labels|descriptions')
  return Array.from(entities, ([qid, entity]) => ({ qid, label: labelOf(entity), description: descriptionOf(entity) }))
}

/** The API leaves `entities` out when an id can't exist. */
const EntitiesSchema = z.object({ entities: z.record(z.string(), EntitySchema).default({}) })

async function getEntities(qids: string[], props: string): Promise<Map<string, Entity>> {
  if (!qids.length) return new Map()
  const found = await getJson(WIKIDATA, { action: 'wbgetentities', ids: qids.join('|'), props })
  return new Map(
    Object.entries(EntitiesSchema.parse(found).entities).filter(([, entity]) => entity.missing === undefined),
  )
}

const currentClaims = (entity: Entity, property: string): Claim[] =>
  (entity.claims[property] ?? []).filter(({ rank, qualifiers }) => rank !== 'deprecated' && !qualifiers?.[P.endTime])

function bestClaims(entity: Entity, property: string): Claim[] {
  const claims = currentClaims(entity, property)
  const preferred = claims.filter(({ rank }) => rank === 'preferred')
  return preferred.length ? preferred : claims
}

function values<T>(claims: Claim[], schema: z.ZodType<T>): T[] {
  return claims.flatMap(({ mainsnak }) => {
    const parsed = schema.safeParse(mainsnak.datavalue?.value)
    return parsed.success ? [parsed.data] : []
  })
}

const itemIds = (claims: Claim[]) => values(claims, ItemValueSchema).map(({ id }) => id)

const labelOf = ({ labels }: Entity): string => (labels.en ?? labels.mul ?? Object.values(labels).at(0))?.value ?? ''
const descriptionOf = ({ descriptions }: Entity): string => descriptions.en?.value ?? ''

const ArticleSchema = z.object({
  query: z.object({
    pages: z.array(z.object({ coordinates: z.array(CoordinateSchema).optional() })),
  }),
})
/** Tried in this order until one has coordinates. */
const WIKIPEDIAS = ['en', 'de', 'fr', 'es', 'it', 'sv', 'no', 'da', 'fi']

async function findArticle(entity: Entity): Promise<PlaceFacts['article']> {
  for (const language of WIKIPEDIAS) {
    const title = entity.sitelinks[`${language}wiki`]?.title
    if (!title) continue
    const host = `${language}.wikipedia.org`
    const found = await getJson(host, { action: 'query', prop: 'coordinates', titles: title, redirects: '1' })
    const coordinate = ArticleSchema.parse(found).query.pages[0]?.coordinates?.[0]
    if (coordinate) {
      return {
        url: `https://${host}/wiki/${encodeURIComponent(title.replaceAll(' ', '_'))}`,
        coordinate,
      }
    }
  }
  return null
}

/** What an item says about the things it refers to: its country, its municipality, what it is. */
const RelatedSchema = z.object({ label: z.string(), continents: z.array(z.string()) })
type Related = z.infer<typeof RelatedSchema>

const continentsOf = (entity: Entity) => itemIds(currentClaims(entity, P.continent))

/** Countries come up again and again, so each item is kept by itself. */
async function getRelated(qids: string[], cacheDir: string): Promise<Map<string, Related>> {
  const file = (qid: string) => join(cacheDir, `related-${qid}.json`)
  const missing = getEntities(
    qids.filter((qid) => !existsSync(file(qid))),
    'labels|claims',
  )
  const related = qids.map(async (qid) => {
    const facts = await saved(file(qid), RelatedSchema, async () => {
      const entity = (await missing).get(qid)
      return entity ? { label: labelOf(entity), continents: continentsOf(entity) } : { label: '', continents: [] }
    })
    return [qid, facts] as const
  })
  return new Map(await Promise.all(related))
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000

/**
 * Null when there is no such item, or one without a name. Kept for a week, so that a check right after a writer's
 * lookup costs no requests.
 */
export const fetchPlaceFacts = (qid: string, cacheDir = join(workDir(), 'cache')): Promise<PlaceFacts | null> =>
  saved(
    join(cacheDir, `place-${qid}.json`),
    PlaceFactsSchema.nullable(),
    () => collectPlaceFacts(qid, cacheDir),
    WEEK_MS,
  )

async function collectPlaceFacts(qid: string, cacheDir: string): Promise<PlaceFacts | null> {
  const entity = (await getEntities([qid], 'labels|descriptions|aliases|claims|sitelinks')).get(qid)
  if (!entity || !labelOf(entity)) return null

  const kindIds = itemIds(bestClaims(entity, P.instanceOf))
  const withinIds = itemIds([...bestClaims(entity, P.within), ...bestClaims(entity, P.location)])
  const countryIds = itemIds(bestClaims(entity, P.country))
  const relatedIds = [...new Set([...countryIds, ...withinIds, ...kindIds])].slice(0, MOST_ITEMS_PER_REQUEST)
  const coordinates = values(bestClaims(entity, P.coordinate), CoordinateValueSchema).map(
    ({ latitude, longitude }) => ({ lat: latitude, lon: longitude }),
  )
  const [related, article] = await Promise.all([
    getRelated(relatedIds, cacheDir),
    // Without a position of its own the item is no use, whatever the articles say.
    coordinates.length ? findArticle(entity) : null,
  ])
  const relatedLabels = (qids: string[]) => qids.flatMap((id) => related.get(id)?.label || [])

  const [area] = values(bestClaims(entity, P.area), QuantityValueSchema)
  const kmPerUnit = area ? KM2_PER_UNIT[area.unit] : undefined
  const title = entity.sitelinks.enwiki?.title
  const label = labelOf(entity)

  return {
    qid,
    label,
    description: descriptionOf(entity),
    names: [...new Set([label, ...(entity.aliases.en ?? []).map(({ value }) => value), ...(title ? [title] : [])])],
    localNames: [...new Set(Object.values(entity.labels).map(({ value }) => value))],
    kinds: relatedLabels(kindIds),
    within: relatedLabels(withinIds),
    countries: countryIds.map((id) => ({ qid: id, label: related.get(id)?.label ?? '' })),
    continents: [
      ...new Set([...continentsOf(entity), ...countryIds.flatMap((id) => related.get(id)?.continents ?? [])]),
    ],
    hasPopulation: currentClaims(entity, P.population).length > 0,
    areaKm2: area && kmPerUnit ? area.amount * kmPerUnit : null,
    coordinates,
    article,
  }
}

/** The distance between the first position and the one furthest from it. */
export const spreadKm = ([first, ...rest]: LatLon[]): number =>
  Math.max(0, ...rest.map((other) => greatCircleKm(first, other)))
