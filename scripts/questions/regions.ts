import type { Region } from '@mapguessr/shared'
import type { PlaceFacts } from './wikidata.ts'

const NORDIC_COUNTRIES = new Set([
  'Q35', // Denmark
  'Q756617', // Kingdom of Denmark
  'Q33', // Finland
  'Q189', // Iceland
  'Q20', // Norway
  'Q34', // Sweden
  'Q4628', // Faroe Islands
  'Q5689', // Åland
])

const CONTINENT_REGIONS: Record<string, Region> = {
  Q46: 'europe',
  Q15: 'africa',
  Q48: 'asia',
  Q49: 'north-america',
  Q18: 'south-america',
  Q55643: 'oceania',
  Q538: 'oceania', // Insular Oceania
  Q3960: 'oceania', // Australian continent
  Q51: 'oceans', // Antarctica
}

/**
 * The regions a place can belong to. Several when its country spans continents (Turkey, France with its islands), none
 * when Wikidata names neither a country nor a continent, as for most wrecks.
 */
export function regionsOf({ countries, continents }: Pick<PlaceFacts, 'countries' | 'continents'>): Set<Region> {
  const nordic = countries.some(({ qid }) => NORDIC_COUNTRIES.has(qid))
  const regions = continents.flatMap((qid) => CONTINENT_REGIONS[qid] ?? [])
  return new Set(nordic ? [...regions.filter((region) => region !== 'europe'), 'nordics'] : regions)
}
