import {
  bboxContains,
  decayKm,
  FRAME_LEVELS,
  greatCircleKm,
  type Frame,
  type LatLon,
  type Region,
} from '@mapguessr/shared'
import { mentions, similarity, wordsPresent } from './text.ts'
import { regionsOf } from './regions.ts'
import type { Draft } from './schemas.ts'
import type { Shape } from './variety.ts'
import { spreadKm, type PlaceFacts } from './wikidata.ts'

/** A problem stops a question. A remark is for the verifier to weigh. */
type ProblemCode =
  | 'unknown-frame'
  | 'no-item'
  | 'no-coordinate'
  | 'several-coordinates'
  | 'no-wikipedia-coordinate'
  | 'coordinates-disagree'
  | 'outside-frame'
  | 'radius-too-large'
  | 'frame-too-wide'
  | 'wrong-region'
  | 'frame-not-named'
  | 'gives-away'
  | 'page-unreadable'
  | 'quote-not-found'
  | 'place-not-on-page'
  | 'duplicate'
export type RemarkCode =
  | 'region-doubtful'
  | 'radius-doubtful'
  | 'country-doubtful'
  | 'area-item'
  | 'tighter-frame'
  | 'other-shape'
  | 'names-item'
  | 'names-country'
  | 'quote-lacks-place'
  | 'same-place'

export interface Finding<Code> {
  code: Code
  /** May hold the answer: for files and agents, never for the terminal. */
  detail: string
}
interface Findings {
  problems: Finding<ProblemCode>[]
  remarks: Finding<RemarkCode>[]
}

const NOTHING: Findings = { problems: [], remarks: [] }
const problem = (code: ProblemCode, detail: string): Findings => ({ problems: [{ code, detail }], remarks: [] })
const remark = (code: RemarkCode, detail: string): Findings => ({ problems: [], remarks: [{ code, detail }] })

/** Leaves out what turned out not to be the case. */
function merge(...results: (Findings | false | '' | null | undefined)[]): Findings {
  const found = results.filter((result) => !!result)
  return {
    problems: found.flatMap(({ problems }) => problems),
    remarks: found.flatMap(({ remarks }) => remarks),
  }
}

/** What the scripts fetched about a draft. */
export interface Evidence {
  facts: PlaceFacts | null
  page: { kind: 'read'; excerpt: string | null; namesPlace: boolean } | { kind: 'unreadable'; why: string }
}

/** A question that exists already, retired ones included. */
export interface Known {
  id: string
  question: string
  place: LatLon & { qid: string }
}

const TOLERANCE_SHARE = 0.1
const MIN_TOLERANCE_KM = 0.3
const MAX_TOLERANCE_KM = 10
/** Positions at sea are often only known roughly. */
const MAX_TOLERANCE_AT_SEA_KM = 50
/** Beyond this share of the frame's decay distance, a pin almost anywhere would be spot on. */
const MAX_RADIUS_SHARE = 0.5
const LARGE_RADIUS_KM = 10

const AREA_KIND = /\b(?:municipality|district|county|province|prefecture|governorate|department)\b/i

/** How far apart two positions of the same place may be before one of them is wrong for this frame. */
export function toleranceKm(frame: Frame, radiusKm: number, { countries }: Pick<PlaceFacts, 'countries'>): number {
  const most = countries.length ? MAX_TOLERANCE_KM : MAX_TOLERANCE_AT_SEA_KM
  return Math.min(most, Math.max(MIN_TOLERANCE_KM, decayKm(frame) * TOLERANCE_SHARE)) + radiusKm
}

interface PlaceContext {
  frame: Frame
  radiusKm: number
  frames: ReadonlyMap<string, Frame>
}

/** Whether an item can be the answer on this frame. The writer's lookup tool runs the same checks. */
export function checkPlace(facts: PlaceFacts | null, { frame, radiusKm, frames }: PlaceContext): Findings {
  if (!facts) return problem('no-item', 'Wikidata has no such item')
  return merge(
    checkPosition(facts, frame, toleranceKm(frame, radiusKm, facts)),
    checkRadius(facts, frame, radiusKm),
    checkItem(facts, frame, frames),
  )
}

function checkPosition({ coordinates, article }: PlaceFacts, frame: Frame, tolerance: number): Findings {
  const [position] = coordinates
  if (!position) return problem('no-coordinate', 'the item has no position on Earth')
  return merge(
    spreadKm(coordinates) > tolerance && problem('several-coordinates', 'the item has several positions far apart'),
    !article && problem('no-wikipedia-coordinate', 'no linked Wikipedia article has a position'),
    article &&
      greatCircleKm(position, article.coordinate) > tolerance &&
      problem('coordinates-disagree', 'Wikidata and Wikipedia put it in different spots'),
    !bboxContains(frame.bbox, position) && problem('outside-frame', `it lies outside the frame ${frame.id}`),
  )
}

function checkRadius({ areaKm2 }: PlaceFacts, frame: Frame, radiusKm: number): Findings {
  const largest = decayKm(frame) * MAX_RADIUS_SHARE
  if (radiusKm > largest) return problem('radius-too-large', `at most ${largest.toFixed(1)} km works on ${frame.id}`)
  if (areaKm2 === null) {
    return radiusKm > LARGE_RADIUS_KM
      ? remark('radius-doubtful', 'nothing in Wikidata says that the place is this large')
      : NOTHING
  }
  const measured = Math.sqrt(areaKm2 / Math.PI)
  const detail = `its area gives a radius of about ${measured.toFixed(1)} km`
  if (radiusKm > measured * 2 + 0.2) return problem('radius-too-large', detail)
  return radiusKm < measured / 4 - 0.2 ? remark('radius-doubtful', detail) : NOTHING
}

function checkItem(facts: PlaceFacts, frame: Frame, frames: ReadonlyMap<string, Frame>): Findings {
  const area = facts.kinds.find((kind) => AREA_KIND.test(kind))
  const tighter = tighterFrames(frame, facts, frames)
  return merge(
    area !== undefined &&
      remark(
        'area-item',
        `it is a ${area}: its position can be far from the town or site, which may have its own item`,
      ),
    tighter.length > 0 && remark('tighter-frame', `these frames show it closer: ${tighter.join(', ')}`),
    frame.level === 'country' &&
      facts.countries.length > 0 &&
      !isCountryOf(frame, facts) &&
      remark('country-doubtful', `Wikidata puts it in ${labels(facts.countries)}`),
  )
}

const isCountryOf = ({ name }: Frame, { countries }: PlaceFacts): boolean =>
  countries.some(({ label }) => mentions(label, name) || mentions(name, label))

/** From 0 for the world up to the closest map. */
const closeness = ({ level }: Pick<Frame, 'level'>): number => FRAME_LEVELS.indexOf(level)

/** Whether this map shows more than one of that level. */
export const isWider = (frame: Frame, level: Frame['level']): boolean => closeness(frame) < closeness({ level })

/** The countries and cities on the list that would show this place on a closer map. */
function tighterFrames(frame: Frame, facts: PlaceFacts, frames: ReadonlyMap<string, Frame>): string[] {
  const [position] = facts.coordinates
  if (!position) return []
  return [...frames.values()]
    .filter((other) => closeness(other) > closeness(frame) && bboxContains(other.bbox, position))
    .filter((other) => other.level === 'city' || (other.level === 'country' && isCountryOf(other, facts)))
    .map(({ id }) => id)
}

const labels = (items: { label: string }[]) => items.map(({ label }) => label).join(', ')

function checkRegion(region: Region, facts: PlaceFacts): Findings {
  const possible = regionsOf(facts)
  if (possible.size === 0 || possible.has(region)) return NOTHING
  const detail = `Wikidata suggests ${[...possible].join(' or ')}, not ${region}`
  // The Nordics are a list of countries, so there is nothing to weigh. Continents have disputed edges and islands.
  return region === 'nordics' || possible.has('nordics')
    ? problem('wrong-region', detail)
    : remark('region-doubtful', detail)
}

const EVERYDAY_NAMES: Record<string, readonly string[]> = {
  'united-kingdom': ['Britain', 'UK'],
  'united-states': ['US', 'USA', 'America'],
}

/** The names a question may use for its frame: "Washington, D.C." is also just "Washington". */
const frameNames = ({ id, name }: Frame): string[] => [name, name.split(',')[0], ...(EVERYDAY_NAMES[id] ?? [])]

const ADMINISTRATIVE =
  /\b(?:municipality|county|province|region|district|commune|department|prefecture|governorate|oblast|borough|parish|metropolitan|city of|state of)\b/gi

/** What can be left of "Central District" or "Lake District": no name by itself, so any question may say it. */
const COMMON_WORDS =
  /^(?:(?:(?:north|south|east|west)+(?:ern)?|central|upper|lower|inner|outer|greater|new|old|national|capital|city|town|lake|river|port|harbou?r|coast(?:al)?|bay|islands?|mountains?|hills?|valley|forest|park)\b\W*)+$/i

/** A place's name and what people would call it: without "(ruin)", ", Ohio" or "Municipality". */
function variants(name: string): string[] {
  const plain = name.replace(/\s*\(.*?\)/g, '').split(',')[0]
  const bare = plain.replace(ADMINISTRATIVE, ' ').trim()
  return [name, plain, ...(COMMON_WORDS.test(bare) ? [] : [bare])].filter((variant) => variant.trim().length >= 3)
}

function checkWording({ question }: Pick<Draft, 'question'>, frame: Frame, facts: PlaceFacts): Findings {
  const allowed = (name: string) => frameNames(frame).some((own) => mentions(own, name) || mentions(name, own))
  const named = (names: string[]) => names.flatMap(variants).find((name) => mentions(question, name) && !allowed(name))

  const countries = facts.countries.map(({ label }) => label)
  const within = facts.within.filter((name) => !countries.includes(name))
  // A ship or a ruin may be named in its question. A town may not: its name is the answer.
  const leak = named(facts.hasPopulation ? [...facts.names, ...within] : within)
  const own = !facts.hasPopulation && named(facts.names)
  const country = frame.level !== 'city' && named(countries)
  const local = frame.level === 'city' || frame.level === 'country'
  return merge(
    local &&
      !frameNames(frame).some((name) => mentions(question, name)) &&
      problem('frame-not-named', `the map shows ${frame.name}, but the text doesn't name it`),
    leak && problem('gives-away', `the text names ${leak}`),
    own && remark('names-item', `the text names the item (${own}): does that tell where it is?`),
    country && remark('names-country', `the text names ${country}, but the frame doesn't`),
  )
}

function checkSource({ source }: Pick<Draft, 'source'>, { page, facts }: Evidence): Findings {
  if (page.kind === 'unreadable') return problem('page-unreadable', page.why)
  const quoted = !!facts && [...facts.names, ...facts.localNames].some((name) => wordsPresent(source.quote, name))
  return merge(
    page.excerpt === null && problem('quote-not-found', "the page doesn't have the quote"),
    !page.namesPlace && !quoted && problem('place-not-on-page', "the page doesn't name the item"),
    !quoted && remark('quote-lacks-place', "the quote doesn't name the item"),
  )
}

export const SAME_TEXT = 0.6
const SAME_SPOT_TEXT = 0.3
const NEARBY_KM = 10

const checkDuplicates = (question: string, place: Known['place'], pool: readonly Known[]): Findings =>
  merge(
    ...pool.map((known) => {
      const likeness = similarity(question, known.question)
      const sameItem = known.place.qid === place.qid
      const sameSpot = sameItem || greatCircleKm(known.place, place) <= NEARBY_KM
      if (likeness >= SAME_TEXT || (sameSpot && likeness >= SAME_SPOT_TEXT)) {
        return problem('duplicate', `like ${known.id}: ${known.question}`)
      }
      return sameItem && remark('same-place', `another question has this answer: ${known.question}`)
    }),
  )

/** What a new question was meant to be. */
export interface Plan {
  level: Frame['level']
  shape: Shape
}

export interface CheckContext {
  frames: ReadonlyMap<string, Frame>
  pool: readonly Known[]
  plan?: Plan
}

const checkPlan = ({ question }: Draft, frame: Frame, { level, shape }: Plan): Findings =>
  merge(
    isWider(frame, level) && problem('frame-too-wide', `planned for a ${level} frame, not ${frame.id}`),
    !shape.fits(question) && remark('other-shape', `to keep the pool varied it should ${shape.brief}`),
  )

/** Every mechanical check of a draft. Pure, so that it can run again on a verifier's corrections. */
export function checkDraft(draft: Draft, evidence: Evidence, { frames, pool, plan }: CheckContext): Findings {
  const frame = frames.get(draft.frameId)
  if (!frame) return problem('unknown-frame', draft.frameId)
  const { facts } = evidence
  const place = checkPlace(facts, { frame, radiusKm: draft.radiusKm, frames })
  if (!facts) return place
  const [position] = facts.coordinates
  return merge(
    place,
    plan && checkPlan(draft, frame, plan),
    checkRegion(draft.region, facts),
    checkWording(draft, frame, facts),
    checkSource(draft, evidence),
    position ? checkDuplicates(draft.question, { qid: draft.qid, ...position }, pool) : NOTHING,
  )
}
