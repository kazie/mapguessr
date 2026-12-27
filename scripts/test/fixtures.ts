import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Frame, LatLon, Question } from '@mapguessr/shared'
import { onTestFinished } from 'vitest'
import type { AgentName, AskAgent } from '../questions/agents.ts'
import type { Evidence } from '../questions/checks.ts'
import type { Draft } from '../questions/schemas.ts'
import type { PlaceFacts } from '../questions/wikidata.ts'

/** A folder for one test, or for the tests of a `beforeEach`. */
export function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'scripts-'))
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

export const at = (lat: number, lon: number): LatLon => ({ lat, lon })

/** A made-up country with a made-up town, so that nothing here can spoil a real question. */
export const FRAMES: ReadonlyMap<string, Frame> = new Map(
  (
    [
      { id: 'world', name: 'The world', level: 'world', bbox: [-180, -90, 180, 90] },
      { id: 'freedonia', name: 'Freedonia', level: 'country', bbox: [10, 50, 20, 60] },
      { id: 'mudville', name: 'Mudville, F.R.', level: 'city', bbox: [14.9, 54.9, 15.1, 55.1] },
    ] satisfies Frame[]
  ).map((frame) => [frame.id, frame]),
)

export const placeFacts = (changes: Partial<PlaceFacts> = {}): PlaceFacts => ({
  qid: 'Q1000001',
  label: 'Leaning Silo',
  description: 'silo in Mudville, Freedonia',
  names: ['Leaning Silo', 'Tilted Silo'],
  localNames: ['Leaning Silo', 'Schiefes Silo'],
  kinds: ['silo'],
  within: ['Mudville Municipality'],
  countries: [{ qid: 'Q2000001', label: 'Freedonia' }],
  continents: ['Q46'],
  hasPopulation: false,
  areaKm2: null,
  coordinates: [at(55, 15)],
  article: { url: 'https://en.wikipedia.org/wiki/Leaning_Silo', coordinate: at(55, 15) },
  ...changes,
})

export const evidence = (facts: Partial<PlaceFacts> = {}): Evidence => ({
  facts: placeFacts(facts),
  page: { kind: 'read', excerpt: 'The goose landed on the Leaning Silo in 1911.', namesPlace: true },
})

export const draft = (changes: Partial<Draft> = {}): Draft => ({
  question: 'In 1911 a goose delivered the election result by landing on a farm building. Where?',
  category: 'odd',
  region: 'europe',
  difficulty: 'normal',
  tone: 'light',
  frameId: 'world',
  qid: 'Q1000001',
  radiusKm: 0.1,
  explanation: 'It landed on the Leaning Silo, which has leaned a little more ever since.',
  source: {
    url: 'https://example.org/goose',
    title: 'The goose of 1911',
    publisher: 'Freedonia Museum',
    quote: 'The goose landed on the Leaning Silo in 1911.',
  },
  ...changes,
})

export function storedQuestion(changes: Partial<Question> = {}): Question {
  const { qid, radiusKm, source, ...content } = draft()
  return {
    id: 'q-0',
    ...content,
    place: { qid, label: 'Leaning Silo', ...at(55, 15), radiusKm },
    sources: [{ ...source, accessed: '2027-01-01' }],
    verification: { verifiedAt: '2027-01-01T12:00:00Z', notes: 'Read the page.' },
    ...changes,
  }
}

/** A forecast that puts everybody in one town, for every question in the brief. */
export const forecastMudville = (brief: string) => ({
  forecasts: [...brief.matchAll(/"id": "(q-\w+)"/g)].map(([, id]) => ({
    id,
    pins: [{ place: 'Mudville', area: 'Freedonia', people: 100 }],
  })),
})

/** Answers for the agents a test needs; a session of any other agent fails it. Each costs a dollar. */
export function fakeAgents(answers: Partial<Record<AgentName, (brief: string) => unknown>>): AskAgent {
  return async (agent, brief, schema) => {
    const answer = answers[agent]
    if (!answer) throw new Error(`No answer for ${agent}`)
    return { value: schema.parse(answer(brief)), costUsd: 1 }
  }
}
