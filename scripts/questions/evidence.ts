import type { Evidence } from './checks.ts'
import { quoteExcerpt, readPage } from './page.ts'
import type { Draft } from './schemas.ts'
import { mentions } from './text.ts'
import { fetchPlaceFacts } from './wikidata.ts'

/** Fetches what the checks need: the item from Wikidata and Wikipedia, and the quoted page. */
export async function gatherEvidence({ qid, source }: Pick<Draft, 'qid' | 'source'>): Promise<Evidence> {
  const [facts, page] = await Promise.all([fetchPlaceFacts(qid), readPage(source.url)])
  if (page.kind === 'unreadable') return { facts, page }
  const names = facts ? [...facts.names, ...facts.localNames] : []
  return {
    facts,
    page: {
      kind: 'read',
      excerpt: quoteExcerpt(page.text, source.quote),
      namesPlace: names.some((name) => mentions(page.text, name)),
    },
  }
}
