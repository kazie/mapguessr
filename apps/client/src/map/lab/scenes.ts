import { clamp, greatCircleKm, wrapLon, type Frame, type Place } from '@mapguessr/shared'
import type { RevealPin } from '@/lib/revealPins.ts'

/** Real landmarks that everybody knows, so that the lab gives nothing away about the questions. */
const PLACES: Record<string, Pick<Place, 'label' | 'lat' | 'lon' | 'radiusKm'>> = {
  world: { label: 'Machu Picchu', lat: -13.163, lon: -72.545, radiusKm: 0 },
  europe: { label: 'Matterhorn', lat: 45.976, lon: 7.658, radiusKm: 0 },
  nordics: { label: 'North Cape', lat: 71.17, lon: 25.78, radiusKm: 0 },
  oceania: { label: 'Fiji', lat: -17.8, lon: 178, radiusKm: 150 },
  sweden: { label: 'Kebnekaise', lat: 67.9, lon: 18.52, radiusKm: 0 },
  norway: { label: 'Trolltunga', lat: 60.124, lon: 6.74, radiusKm: 0 },
  'new-zealand': { label: 'Milford Sound', lat: -44.67, lon: 167.93, radiusKm: 10 },
  paris: { label: 'Eiffel Tower', lat: 48.8583, lon: 2.2945, radiusKm: 0 },
  stockholm: { label: 'Vasa Museum', lat: 59.328, lon: 18.0914, radiusKm: 0 },
  'new-york': { label: 'Statue of Liberty', lat: 40.6892, lon: -74.0445, radiusKm: 0.2 },
}

const NAMES =
  'Astrid,Bo,Chidi,Dagny,Elif,Farid,Gösta,Hanako,Ingrid,João,Karin,Lars-Erik,Mei,Nils,Olga,Priya,Quentin,Rasmus,Saga,Tuva,Ulf,Vera,Wilma,Xavier,Yusuf,Zoë,Åke,Ärla,Örjan,The one with a long name'.split(
    ',',
  )

export function placeIn({ id, name, bbox: [west, south, east, north] }: Frame): Place {
  const middle = {
    label: `The middle of ${name}`,
    lat: (south + north) / 2,
    lon: wrapLon((west + east) / 2),
    radiusKm: 0,
  }
  return { qid: 'Q1', ...(PLACES[id] ?? middle) }
}

/** `same`: everyone in one spot. `near`: a close race. */
export type Spread = 'wide' | 'near' | 'same'

/** Repeatable, so that two themes can be compared on the same pins. */
function* randomNumbers(seed: number): Generator<number, never> {
  for (let state = seed; ;) {
    state = (state * 48271) % 2147483647
    yield state / 2147483647
  }
}

/** Furthest first, as the game sends them. */
export function fakePins(frame: Frame, place: Place, count: number, spread: Spread): RevealPin[] {
  const random = randomNumbers(count * 7919 + 17)
  const between = (low: number, high: number) => low + random.next().value * (high - low)
  const [west, south, east, north] = frame.bbox
  const size = { wide: 1, near: 0.12, same: 0 }[spread]
  const top = Math.min(north, 72)
  const bottom = Math.max(south, -56)
  const pins = NAMES.slice(0, count).map((name, color): RevealPin => {
    const away = size * between(0.05, 0.5) ** 1.3 * 1.6
    const at = {
      lat: clamp(place.lat + (between(0, 1) < 0.5 ? -1 : 1) * away * (top - bottom), bottom, top),
      lon: wrapLon(place.lon + (between(0, 1) < 0.5 ? -1 : 1) * away * (east - west)),
    }
    return { id: name, name, color, ...at, distanceKm: greatCircleKm(at, place) }
  })
  return pins.sort((a, b) => b.distanceKm - a.distanceKm)
}

export const isSpread = (value: unknown): value is Spread => value === 'wide' || value === 'near' || value === 'same'
