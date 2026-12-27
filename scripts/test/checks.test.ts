import { describe, expect, it } from 'vitest'
import { checkDraft, type Evidence, type Known, type Plan } from '../questions/checks.ts'
import type { Draft } from '../questions/schemas.ts'
import type { PlaceFacts } from '../questions/wikidata.ts'
import { at, draft, evidence, FRAMES } from './fixtures.ts'

function check(
  changes: Partial<Draft> = {},
  facts: Partial<PlaceFacts> = {},
  { page, pool = [], plan }: { page?: Evidence['page']; pool?: Known[]; plan?: Plan } = {},
) {
  const found = { ...evidence(facts), ...(page ? { page } : {}) }
  const { problems, remarks } = checkDraft(draft(changes), found, { frames: FRAMES, pool, plan })
  return { problems: problems.map(({ code }) => code), remarks: remarks.map(({ code }) => code) }
}
/** The fixture stands inside a country and a city that would show it closer. */
const onWorld = (...remarks: string[]) => ({ problems: [], remarks: ['tighter-frame', ...remarks] })
const inMudville = { frameId: 'mudville', question: 'Where in Mudville did the goose land?' }
const inFreedonia = { frameId: 'freedonia', question: 'Where in Freedonia did the goose land?' }

it('finds nothing wrong with a sound draft', () => {
  expect(check(inMudville)).toEqual({ problems: [], remarks: [] })
})

describe('the place', () => {
  it('needs an item with a position', () => {
    expect(check({}, { coordinates: [] }).problems).toEqual(['no-coordinate'])
    const nothing = checkDraft(draft(), { ...evidence(), facts: null }, { frames: FRAMES, pool: [] })
    expect(nothing.problems.map(({ code }) => code)).toEqual(['no-item'])
  })
  it('needs Wikipedia to agree', () => {
    const article = (lat: number) => ({
      article: { url: 'https://en.wikipedia.org/wiki/X', coordinate: { lat, lon: 15 } },
    })
    expect(check({}, article(55.05)).problems).toEqual([])
    expect(check({}, article(55.2)).problems).toEqual(['coordinates-disagree'])
    expect(check(inMudville, article(55.05)).problems).toEqual(['coordinates-disagree'])
    expect(check({}, { ...article(55.3), countries: [] }).problems).toEqual([])
    expect(check({}, { article: null }).problems).toEqual(['no-wikipedia-coordinate'])
  })
  it('refuses an item in several places', () => {
    const coordinates = [at(55, 15), at(40, 15)]
    expect(check({}, { coordinates }).problems).toEqual(['several-coordinates'])
  })
  it('must lie in the frame', () => {
    const coordinate = at(40, 15)
    const facts = { coordinates: [coordinate], article: { url: 'https://en.wikipedia.org/wiki/X', coordinate } }
    expect(check(inFreedonia, facts).problems).toEqual(['outside-frame'])
  })
  it('may not count half the map as spot on', () => {
    expect(check({ ...inFreedonia, radiusKm: 100 }).problems).toEqual(['radius-too-large'])
  })
  it('may not be larger than its area', () => {
    expect(check({ ...inFreedonia, radiusKm: 5 }, { areaKm2: 3 }).problems).toEqual(['radius-too-large'])
    expect(check({ ...inMudville, radiusKm: 1 }, { areaKm2: 3 })).toEqual({ problems: [], remarks: [] })
    expect(check({ radiusKm: 30 }).remarks).toContain('radius-doubtful')
  })
  it('may stand for a whole municipality only if the verifier agrees', () => {
    expect(check({}, { kinds: ['municipality of Freedonia'] })).toEqual({
      problems: [],
      remarks: ['area-item', 'tighter-frame'],
    })
  })
  it('gets no closer frame when no country or city shows it', () => {
    const coordinate = at(40, 15)
    const facts = { coordinates: [coordinate], article: { url: 'https://en.wikipedia.org/wiki/X', coordinate } }
    expect(check({}, facts)).toEqual({ problems: [], remarks: [] })
    expect(
      check(
        {},
        {
          countries: [{ qid: 'Q3', label: 'Sylvania' }],
          coordinates: [at(55, 15.5)],
          article: { url: 'https://en.wikipedia.org/wiki/X', coordinate: at(55, 15.5) },
        },
      ).remarks,
    ).toEqual([])
  })
  it('needs a known frame', () => expect(check({ frameId: 'atlantis' }).problems).toEqual(['unknown-frame']))
})

describe('the region', () => {
  const sweden = { countries: [{ qid: 'Q34', label: 'Sweden' }] }
  it('is certain for the Nordics', () => {
    expect(check({ region: 'nordics' }, sweden).problems).toEqual([])
    expect(check({ region: 'europe' }, sweden).problems).toEqual(['wrong-region'])
    expect(check({ region: 'nordics' }).problems).toEqual(['wrong-region'])
  })
  it('is a matter for the verifier elsewhere', () => {
    expect(check({ region: 'oceania' })).toEqual(onWorld('region-doubtful'))
  })
  it('is unknown for a wreck without a country', () => {
    const wreck = { countries: [], continents: [], within: [] }
    expect(check({ region: 'oceans' }, wreck).problems).toEqual([])
  })
})

describe('the wording', () => {
  it('must name the city or country of its frame', () => {
    expect(check({ frameId: 'freedonia' }).problems).toEqual(['frame-not-named'])
    expect(check(inFreedonia).problems).toEqual([])
    expect(check(inMudville).problems).toEqual([])
  })
  it('may not name what the place lies in', () => {
    expect(check({ question: 'Where near Mudville did the goose land?' }).problems).toEqual(['gives-away'])
  })
  it.each([
    ['Lower Mudville District', 'Where in the lower Mudville valley did the goose land?', ['gives-away']],
    ['Central District', 'Where near a central station did the goose land?', []],
    ['Northern Lake Region', 'Where by a northern lake did the goose land?', []],
  ])('may say the ordinary words in %s', (within, question, problems) => {
    expect(check({ question }, { within: [within] }).problems).toEqual(problems)
  })
  it('may not name a town that is the answer', () => {
    const town = { names: ['Mudville (town)'], hasPopulation: true, within: [] }
    expect(check({ question: 'Where is Mudville, home of the goose?' }, town).problems).toEqual(['gives-away'])
  })
  it('leaves other names to the verifier', () => {
    expect(check({ question: 'Where is the Leaning Silo?' })).toEqual(onWorld('names-item'))
    expect(check({ question: 'Where did a goose of Freedonia land?' })).toEqual(onWorld('names-country'))
  })
})

describe('the source', () => {
  it('must be readable, hold the quote and name the place', () => {
    expect(check({}, {}, { page: { kind: 'unreadable', why: 'HTTP 403' } }).problems).toEqual(['page-unreadable'])
    const page = { kind: 'read', excerpt: null, namesPlace: false } as const
    const source = { ...draft().source, quote: 'It landed at noon.' }
    expect(check({ source }, {}, { page }).problems).toEqual(['quote-not-found', 'place-not-on-page'])
  })
  it('may name the place in other words in the quote', () => {
    const page = { kind: 'read', excerpt: 'found', namesPlace: false } as const
    const source = { ...draft().source, quote: 'It chose the silo that was leaning.' }
    expect(check({ source }, { names: ['Silo of Leaning'] }, { page }).problems).toEqual([])
  })
  it('gets a remark when the quote has another name for the place', () => {
    const source = { ...draft().source, quote: 'The goose landed on it in 1911.' }
    expect(check({ source })).toEqual(onWorld('quote-lacks-place'))
  })
})

describe('the plan', () => {
  const plan = (level: Plan['level'], fits = true): Plan => ({ level, shape: { brief: 'be short', fits: () => fits } })
  it('allows a tighter map than planned, never a wider one', () => {
    expect(check({}, {}, { plan: plan('country') }).problems).toEqual(['frame-too-wide'])
    expect(check(inMudville, {}, { plan: plan('country') })).toEqual({ problems: [], remarks: [] })
  })
  it('tells the verifier about another shape', () => {
    expect(check(inMudville, {}, { plan: plan('city', false) }).remarks).toEqual(['other-shape'])
  })
})

describe('duplicates', () => {
  const known = (question: string, place: Partial<Known['place']> = {}): Known => ({
    id: 'q-1',
    question,
    place: { qid: 'Q7', lat: -30, lon: 100, ...place },
  })
  const reworded = 'Where did the goose with the 1911 election result land?'

  it('refuses the same text wherever the answer is', () => {
    expect(check({}, {}, { pool: [known(draft().question)] }).problems).toEqual(['duplicate'])
  })
  it('refuses a rewording with the answer in the same spot', () => {
    expect(check({}, {}, { pool: [known(reworded, at(55.01, 15))] }).problems).toEqual(['duplicate'])
    expect(check({}, {}, { pool: [known(reworded)] }).problems).toEqual([])
  })
  it('allows another story about the same place, with a remark', () => {
    const pool = [known('Which silo was painted pink by striking bakers?', { qid: 'Q1000001', lat: 55, lon: 15 })]
    expect(check({}, {}, { pool })).toEqual(onWorld('same-place'))
  })
})
