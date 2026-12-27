import type { ExpressionSpecification, FilterSpecification, LayerSpecification } from 'maplibre-gl'
import type { MapPalette } from '@/themes/palettes.ts'
import { isKind, isPolygon } from './filters.ts'

const isAboveGround = (kind: string): FilterSpecification => ['all', isKind(kind), ['!', ['has', 'is_tunnel']]]

/** Lakes, and rivers wide enough to have an area. */
const IS_LAKE: FilterSpecification = ['all', isPolygon, ['!', isKind('ocean', 'swimming_pool', 'fountain')]]

type Stop = [zoom: number, px: number]

/** A line width that grows with the zoom. */
const byZoom = (...stops: Stop[]): ExpressionSpecification => [
  'interpolate',
  ['exponential', 1.6],
  ['zoom'],
  ...stops.flat(),
]

/** Sea, land, lakes and borders, without any names. World and country frames show nothing more before the reveal. */
export function landLayers(source: string, palette: MapPalette, { parks }: { parks: boolean }): LayerSpecification[] {
  const id = (name: string) => `${source}-${name}`
  return [
    {
      id: id('ocean'),
      type: 'fill',
      source,
      'source-layer': 'water',
      filter: isKind('ocean'),
      paint: { 'fill-color': palette.sea },
    },
    ...shoreLayers(source, palette),
    {
      id: id('land'),
      type: 'fill',
      source,
      'source-layer': 'earth',
      filter: isPolygon,
      paint: { 'fill-color': palette.land },
    },
    ...(parks ? [parkLayer(source, palette)] : []),
    {
      id: id('lakes'),
      type: 'fill',
      source,
      'source-layer': 'water',
      filter: IS_LAKE,
      paint: { 'fill-color': palette.sea },
    },
    {
      id: id('banks'),
      type: 'line',
      source,
      'source-layer': 'water',
      filter: IS_LAKE,
      paint: { 'line-color': palette.coast, 'line-width': byZoom([4, 0.3], [12, 0.9]), 'line-opacity': 0.55 },
    },
    {
      id: id('coast'),
      type: 'line',
      source,
      'source-layer': 'earth',
      filter: isPolygon,
      layout: { 'line-join': 'round' },
      paint: { 'line-color': palette.coast, 'line-width': byZoom([1, 0.6], [5, 1.1], [12, 1.6]) },
    },
    {
      id: id('borders'),
      type: 'line',
      source,
      'source-layer': 'boundaries',
      filter: ['<=', ['get', 'kind_detail'], 2],
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': palette.border,
        'line-width': byZoom([1, 0.6], [5, 1.3], [12, 2.4]),
        'line-dasharray': [3, 1.5],
      },
    },
  ]
}

const parkLayer = (source: string, palette: MapPalette): LayerSpecification => ({
  id: `${source}-parks`,
  type: 'fill',
  source,
  'source-layer': 'landuse',
  filter: isKind(
    ...['park', 'forest', 'wood', 'grass', 'garden', 'cemetery', 'golf_course', 'meadow'],
    ...['scrub', 'grassland', 'village_green', 'allotments', 'recreation_ground', 'zoo'],
  ),
  paint: { 'fill-color': palette.park },
})

/** Grows to its full size while the map is still small, where it would smother the islands. */
const shoreSize = (px: number): ExpressionSpecification => ['interpolate', ['linear'], ['zoom'], 0, px * 0.4, 3, px]

/** Lies under the land, so that it only shows on the sea. */
function shoreLayers(source: string, { shore }: MapPalette): LayerSpecification[] {
  const base = { type: 'line', source, 'source-layer': 'earth', filter: isPolygon } as const
  switch (shore.kind) {
    case 'glow':
      return [
        {
          ...base,
          id: `${source}-shore`,
          layout: { 'line-join': 'round' },
          paint: {
            'line-color': shore.color,
            'line-width': shoreSize(shore.width * 2),
            'line-blur': shoreSize(shore.width),
            'line-opacity': 0.6,
          },
        },
      ]
    case 'ripples':
      return shore.offsets.map((offset, i) => ({
        ...base,
        id: `${source}-shore-${i}`,
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': shore.color,
          'line-width': 0.7,
          'line-offset': shoreSize(-offset),
          'line-opacity': 0.55 - i * 0.15,
        },
      }))
  }
}

interface Street {
  kind: string
  /** From the zoom where the street appears. */
  width: [Stop, ...Stop[]]
}

const STREETS: readonly Street[] = [
  {
    kind: 'path',
    width: [
      [14.5, 0.4],
      [18, 3],
    ],
  },
  {
    kind: 'minor_road',
    width: [
      [12, 0.3],
      [14, 1.4],
      [18, 11],
    ],
  },
  {
    kind: 'major_road',
    width: [
      [8, 0.4],
      [12, 1.5],
      [15, 4],
      [18, 15],
    ],
  },
  {
    kind: 'highway',
    width: [
      [7, 0.6],
      [12, 2.2],
      [15, 6],
      [18, 19],
    ],
  },
]

/** Goes on top of the land in city frames: rivers, buildings, railways and streets. */
export function cityLayers(source: string, palette: MapPalette): LayerSpecification[] {
  const id = (name: string) => `${source}-${name}`
  return [
    {
      id: id('buildings'),
      type: 'fill',
      source,
      'source-layer': 'buildings',
      minzoom: 13,
      paint: {
        'fill-color': palette.buildings,
        'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.5, 0.8],
      },
    },
    {
      id: id('rivers'),
      type: 'line',
      source,
      'source-layer': 'water',
      filter: isKind('river', 'canal', 'stream'),
      paint: { 'line-color': palette.sea, 'line-width': byZoom([9, 0.8], [14, 3], [18, 12]) },
    },
    {
      id: id('rails'),
      type: 'line',
      source,
      'source-layer': 'roads',
      filter: isAboveGround('rail'),
      minzoom: 11,
      paint: { 'line-color': palette.rail, 'line-width': byZoom([11, 0.4], [18, 3]), 'line-opacity': 0.6 },
    },
    ...streetLayers(source, 'casing', palette.roadCasing, 1.2),
    ...streetLayers(source, 'fill', palette.road, 0),
  ]
}

const streetLayers = (source: string, part: string, color: string, extraPx: number): LayerSpecification[] =>
  STREETS.map(({ kind, width }) => ({
    id: `${source}-${kind}-${part}`,
    type: 'line',
    source,
    'source-layer': 'roads',
    filter: isAboveGround(kind),
    minzoom: width[0][0],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': color, 'line-width': byZoom(...width.map(([zoom, px]): Stop => [zoom, px + extraPx])) },
  }))
