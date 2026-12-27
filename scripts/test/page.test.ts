import { afterEach, describe, expect, it, vi } from 'vitest'
import { htmlToText, passages, quoteExcerpt, readPage } from '../questions/page.ts'

afterEach(() => vi.unstubAllGlobals())

describe('htmlToText', () => {
  it('keeps what a reader sees, one line per block', () => {
    const html = `<head><title>x</title></head><body><script>var hidden = "<p>no</p>"</script>
      <h1>The&nbsp;goose</h1><!-- not this --><p>It <b>land</b>ed in
      Malm&ouml; &#8212; twice &amp; loudly.</p></body>`
    expect(htmlToText(html)).toBe('The goose\nIt landed in Malmö — twice & loudly.')
  })
})

describe('quoteExcerpt', () => {
  const page = 'Before it.\nThe “goose” landed[12] on the\u00a0silo – at noon.\nAfter it.'
  it('finds a quote despite typography, reference marks and line breaks', () => {
    expect(quoteExcerpt(page, 'The "goose" landed on the silo - at noon.', 0)).toBe(
      'The “goose” landed on the\u00a0silo – at noon.',
    )
  })
  it('adds the text around it', () => {
    expect(quoteExcerpt(page, 'landed on the silo', 1000)).toMatch(/^Before it[\s\S]*After it\.$/)
  })
  it('refuses a quote with a changed or missing word', () => {
    expect(quoteExcerpt(page, 'The goose landed on a silo')).toBeNull()
    expect(quoteExcerpt(page, ' ')).toBeNull()
  })
})

describe('passages', () => {
  const page = [
    'A long introduction about farming in general.',
    'The goose was an ordinary goose, bred nearby.',
    'The goose landed on the silo at noon that day.',
  ].join('\n')
  it('puts the best match first', () => expect(passages(page, 'goose silo')[0]).toContain('landed on the silo'))
  it('ignores accents and single letters', () => {
    expect(
      passages(
        'In Malmo a goose landed on the silo that day.\nA plain sentence about nothing at all, again.',
        'a Malmö',
      ),
    ).toHaveLength(1)
  })
  it('shows the start when nothing matches', () => expect(passages(page, 'zeppelin')[0]).toContain('introduction'))
})

describe('readPage', () => {
  const answer = (body: ConstructorParameters<typeof Response>[0], type: string, status = 200) =>
    vi.stubGlobal('fetch', async () => new Response(body, { status, headers: { 'content-type': type } }))

  it('decodes the charset the page names', async () => {
    answer(new Uint8Array([0x3c, 0x70, 0x3e, 0x4d, 0x61, 0x6c, 0x6d, 0xf6]), 'text/html; charset=iso-8859-1')
    expect(await readPage('https://example.org')).toEqual({ kind: 'read', text: 'Malmö' })
  })
  it('reports what it cannot read', async () => {
    answer('%PDF', 'application/pdf')
    expect(await readPage('https://example.org')).toMatchObject({ kind: 'unreadable' })
    answer('no', 'text/html', 403)
    expect(await readPage('https://example.org')).toEqual({ kind: 'unreadable', why: 'HTTP 403' })
  })
})
