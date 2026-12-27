/**
 * The research tool of the question agents: finds Wikidata items, tells whether one is usable, and reads pages the way
 * the checks do. It never prints a coordinate.
 *
 *   node scripts/lookup.ts search "words"
 *   node scripts/lookup.ts place Q90 world 10
 *   node scripts/lookup.ts page "https://…" "words to find"
 */
import { loadFrames } from '@mapguessr/server/frames.ts'
import { describePlace } from './questions/briefs.ts'
import { checkPlace } from './questions/checks.ts'
import { passages, readPage } from './questions/page.ts'
import { regionsOf } from './questions/regions.ts'
import { fetchPlaceFacts, searchItems } from './questions/wikidata.ts'

const USAGE = 'Use: search "words" | place <qid> <frame-id> <radius in km> | page <url> "words"'

async function search(words: string): Promise<string> {
  const items = await searchItems(words)
  return items.map(({ qid, label, description }) => `${qid} | ${label} | ${description}`).join('\n') || 'Nothing found.'
}

async function place(qid: string, frameId: string, radius: string): Promise<string> {
  const frames = loadFrames()
  const frame = frames.get(frameId)
  if (!frame) return `There is no frame "${frameId}".`
  if (!/^Q\d+$/.test(qid)) return `"${qid}" is not an item id such as Q90.`
  const radiusKm = Number(radius)
  if (!(radiusKm >= 0)) return 'Give the radius in km, such as 0.2.'
  const facts = await fetchPlaceFacts(qid)
  const { problems, remarks } = checkPlace(facts, { frame, radiusKm, frames })
  const regions = facts ? [...regionsOf(facts)] : []
  return [
    ...(facts ? [describePlace(facts), `- region: ${regions.join(' or ') || 'not known to Wikidata'}`] : []),
    problems.length ? 'NOT USABLE:' : 'USABLE',
    ...problems.map(({ detail }) => `- ${detail}`),
    ...remarks.map(({ detail }) => `- note: ${detail}`),
  ].join('\n')
}

async function page(url: string, words: string): Promise<string> {
  const result = await readPage(url)
  if (result.kind === 'unreadable') return `Can't read this page (${result.why}). Use another source.`
  return passages(result.text, words).join('\n\n') || 'The page has no text. Use another source.'
}

const [command, first = '', second = '', third = '0'] = process.argv.slice(2)
const commands: Record<string, () => Promise<string>> = {
  search: () => search(first),
  place: () => place(first, second, third),
  page: () => page(first, second),
}
try {
  console.log(first && command in commands ? await commands[command]() : USAGE)
} catch {
  console.log('The lookup failed: the site may be busy. Try once more, or go on without it.')
}
