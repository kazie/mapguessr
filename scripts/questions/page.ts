import { politeFetch } from './http.ts'
import { fold } from './text.ts'

const LONGEST_PAGE = 5_000_000

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  sbquo: '‚',
  ldquo: '“',
  rdquo: '”',
  bdquo: '„',
  hellip: '…',
  bull: '•',
  euro: '€',
  minus: '−',
  prime: '′',
  Prime: '″',
  ensp: ' ',
  emsp: ' ',
  thinsp: ' ',
  zwnj: '',
  zwj: '',
}
/** The names of the characters from U+00A0 to U+00FF, in order. */
const LATIN1 = `nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3
  acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig
  Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash
  Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc
  euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml
  yacute thorn yuml`.split(/\s+/)
LATIN1.forEach((name, i) => (ENTITIES[name] = String.fromCodePoint(0xa0 + i)))

function decodeEntities(text: string): string {
  return text.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]+\d*));/gi, (whole, hex, decimal, name) => {
    if (name) return ENTITIES[name] ?? whole
    const code = hex ? parseInt(hex, 16) : Number(decimal)
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole
  })
}

const INVISIBLE = /<!--[\s\S]*?-->|<(script|style|noscript|template|svg|head)\b[\s\S]*?<\/\1\s*>/gi
const BLOCK_TAG =
  /<\/?(?:address|article|aside|blockquote|br|dd|div|dl|dt|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|table|tbody|td|th|thead|tr|ul)\b[^>]*>/gi

/** The page as a reader sees it, one line per block. */
export function htmlToText(html: string): string {
  const text = html
    .replace(INVISIBLE, ' ')
    .replace(/\s+/g, ' ')
    .replace(BLOCK_TAG, '\n')
    .replace(/<[^>]*>/g, '')
  return decodeEntities(text)
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n[ \n]*/g, '\n')
    .trim()
}

/** Reference marks such as [12] or [note 3], which readers skip when they copy a sentence. */
const REFERENCE_MARK = /\[(?:\d+|[a-z]|note \d+|citation needed)\]/gi
const withoutReferences = (text: string) => text.replace(REFERENCE_MARK, '')

/** One character reduced to what counts when comparing a quote: '' for white space and invisible characters. */
const essence = (char: string): string =>
  char
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\u00ad\u200b-\u200f\u2060\ufeff]/g, '')
    .replace(/[‘’‚′`´]/g, "'")
    .replace(/[“”„″«»]/g, '"')
    .replace(/[‐-―−]/g, '-')

/** The quote with `context` characters around it, or null when the page doesn't have it word for word. */
export function quoteExcerpt(page: string, quote: string, context = 500): string | null {
  const text = withoutReferences(page)
  let essential = ''
  const positions: number[] = []
  let position = 0
  for (const char of text) {
    const kept = essence(char)
    essential += kept
    for (let i = 0; i < kept.length; i++) positions.push(position)
    position += char.length
  }
  const wanted = Array.from(withoutReferences(quote), essence).join('')
  const at = wanted ? essential.indexOf(wanted) : -1
  if (at < 0) return null
  const start = Math.max(0, positions[at] - context)
  return text.slice(start, positions[at + wanted.length - 1] + 1 + context).trim()
}

/** Blocks of the page that contain one of `words`, best matches first; the start of the page when none do. */
export function passages(page: string, words: string, limit = 8): string[] {
  const wanted = fold(words)
    .split(' ')
    .filter((word) => word.length > 1)
  const blocks = page.split('\n').filter((block) => block.length > 40)
  const hits = blocks
    .map((block) => {
      const text = fold(block)
      return { block, score: wanted.filter((word) => text.includes(word)).length }
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ block }) => block)
  return (hits.length ? hits : blocks).slice(0, limit)
}

type PageResult = { kind: 'read'; text: string } | { kind: 'unreadable'; why: string }

/** Fetches a page as text. Failing to read one is an ordinary outcome: many sites refuse scripts. */
export async function readPage(url: string): Promise<PageResult> {
  try {
    const response = await politeFetch(url)
    if (!response.ok) return { kind: 'unreadable', why: `HTTP ${response.status}` }
    const type = response.headers.get('content-type') ?? ''
    if (!/text\/|html|xml/i.test(type)) return { kind: 'unreadable', why: `not a text page (${type || 'no type'})` }
    const body = decodeBody(response.body.subarray(0, LONGEST_PAGE), type)
    return { kind: 'read', text: /text\/plain/i.test(type) ? body : htmlToText(body) }
  } catch (error) {
    return { kind: 'unreadable', why: error instanceof Error ? error.name : 'fetch failed' }
  }
}

function decodeBody(bytes: Uint8Array, contentType: string): string {
  const declared = /charset=["']?([\w-]+)/i
  const charset =
    declared.exec(contentType)?.[1] ?? declared.exec(new TextDecoder('latin1').decode(bytes.subarray(0, 2048)))?.[1]
  try {
    return new TextDecoder(charset).decode(bytes)
  } catch {
    return new TextDecoder().decode(bytes)
  }
}
