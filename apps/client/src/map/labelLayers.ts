import type { ExpressionSpecification, FilterSpecification, SymbolLayerSpecification } from 'maplibre-gl'
import type { Frame } from '@mapguessr/shared'
import { mapFontFaces } from '@/themes/fonts.ts'
import type { MapPalette } from '@/themes/palettes.ts'
import { isKind } from './filters.ts'

/** Names of the fonts within a map style. */
type LabelFont = keyof MapPalette['fonts']

interface Label {
  name: string
  layer: 'places' | 'water' | 'roads'
  filter: ExpressionSpecification
  font: LabelFont
  /** Pairs of zoom and pixels. */
  size: readonly [number, number, ...number[]]
  minzoom?: number
  maxzoom?: number
  along?: true
  /** Lower comes first when names compete for room. */
  rank?: ExpressionSpecification
  layout?: SymbolLayerSpecification['layout']
}

const NAME: ExpressionSpecification = ['coalesce', ['get', 'name:en'], ['get', 'name']]
/** The map files tag a name's `script` unless it is Latin. Without an English name those would be unreadable to most. */
const IS_READABLE: ExpressionSpecification = ['any', ['has', 'name:en'], ['!', ['has', 'script']]]

const LAND_LABELS: readonly Label[] = [
  {
    name: 'localities',
    layer: 'places',
    filter: isKind('locality'),
    font: 'place',
    size: [4, 11, 8, 14, 12, 17],
    minzoom: 3.5,
    rank: ['-', ['coalesce', ['get', 'population_rank'], 0]],
    layout: { 'text-max-width': 8 },
  },
  {
    name: 'countries',
    layer: 'places',
    filter: isKind('country'),
    font: 'country',
    size: [1, 10, 4, 15, 7, 24],
    maxzoom: 8,
    rank: ['-', ['coalesce', ['get', 'population_rank'], 0]],
    layout: { 'text-letter-spacing': 0.08, 'text-max-width': 7 },
  },
  {
    name: 'seas',
    layer: 'water',
    filter: isKind('ocean', 'sea', 'bay', 'strait', 'fjord'),
    font: 'sea',
    size: [1, 11, 5, 16],
    layout: { 'text-letter-spacing': 0.1, 'text-max-width': 6 },
  },
]

const CITY_LABELS: readonly Label[] = [
  {
    name: 'streets',
    layer: 'roads',
    filter: isKind('highway', 'major_road', 'minor_road'),
    font: 'place',
    size: [12, 10, 17, 14],
    minzoom: 13,
    along: true,
  },
  {
    name: 'districts',
    layer: 'places',
    filter: isKind('neighbourhood', 'macrohood'),
    font: 'country',
    size: [10, 11, 15, 17],
    minzoom: 10,
    maxzoom: 16,
    layout: { 'text-letter-spacing': 0.06, 'text-max-width': 7 },
  },
  {
    name: 'waters',
    layer: 'water',
    filter: isKind('river', 'canal'),
    font: 'sea',
    size: [11, 13],
    minzoom: 11,
    along: true,
  },
]

const labelsOf = (level: Frame['level']): readonly Label[] =>
  level === 'city' ? [...CITY_LABELS, ...LAND_LABELS] : LAND_LABELS

interface LabelOptions {
  source: string
  palette: MapPalette
  /** Makes all names larger. */
  scale: number
  opacity: number
}

function toLayer(label: Label, { source, palette, scale, opacity }: LabelOptions): SymbolLayerSpecification {
  const onWater = label.layer === 'water'
  const filter: FilterSpecification = ['all', label.filter, IS_READABLE]
  return {
    id: `label-${label.name}`,
    type: 'symbol',
    source,
    'source-layer': label.layer,
    filter,
    ...(label.minzoom !== undefined && { minzoom: label.minzoom }),
    ...(label.maxzoom !== undefined && { maxzoom: label.maxzoom }),
    layout: {
      'text-field': NAME,
      'text-font': [label.font],
      'text-size': [
        'interpolate',
        ['linear'],
        ['zoom'],
        ...label.size.map((value, i) => (i % 2 ? value * scale : value)),
      ],
      'text-padding': 6,
      ...(label.along && { 'symbol-placement': 'line' }),
      ...(label.rank && { 'symbol-sort-key': label.rank }),
      ...label.layout,
    },
    paint: {
      'text-color': onWater ? palette.seaText : palette.landText,
      'text-halo-color': onWater ? palette.seaHalo : palette.landHalo,
      'text-halo-width': 1.4,
      'text-opacity': opacity,
      'text-opacity-transition': { duration: 1200, delay: 0 },
    },
  }
}

/** Names of places, seas and streets, in the order they are drawn. The last one wins where names compete for room. */
export const labelLayers = (level: Frame['level'], options: LabelOptions): SymbolLayerSpecification[] =>
  labelsOf(level).map((label) => toLayer(label, options))

export const labelFonts = ({ fonts }: MapPalette) => ({
  country: mapFontFaces(fonts.country),
  place: mapFontFaces(fonts.place),
  sea: mapFontFaces(fonts.sea),
})
