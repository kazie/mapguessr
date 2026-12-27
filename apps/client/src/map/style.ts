import type { GeoJSONSourceSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl'
import { tilesetOf, type Frame } from '@mapguessr/shared'
import type { MapPalette } from '@/themes/palettes.ts'
import { cityLayers, landLayers } from './baseLayers.ts'
import { isGlobe } from './camera.ts'
import type { GeoJsonData } from './geojson.ts'
import type { Position } from './geodesy.ts'
import { labelFonts, labelLayers } from './labelLayers.ts'
import { tileFileUrl } from './tileFiles.ts'

const ATTRIBUTION =
  '<a href="https://protomaps.com" target="_blank" rel="noopener">Protomaps</a> ' +
  '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>'
const GRATICULE_DEG = 15

/** What a component draws on top of the map. */
export interface Overlay {
  sources: Record<string, GeoJSONSourceSpecification>
  layers: LayerSpecification[]
}

interface StyleOptions {
  frame: Frame
  globe: boolean
  palette: MapPalette
  /** `none` leaves names out of the map altogether. `hidden` prepares them, so that they can fade in. */
  names: 'none' | 'hidden' | 'shown'
  /** Makes all names larger. */
  nameScale?: number
  overlay: Overlay
}

export function mapStyle({ frame, globe, palette, names, nameScale = 1, overlay }: StyleOptions): StyleSpecification {
  const tileset = tilesetOf(frame)
  const isDetailed = tileset !== 'world'
  return {
    version: 8,
    // A plain value: an expression breaks the globe, see https://github.com/maplibre/maplibre-gl-js/issues/9179
    projection: { type: isGlobe(frame, globe) ? 'globe' : 'mercator' },
    'font-faces': labelFonts(palette),
    sources: {
      // Under a country's or city's own file, so that the map doesn't end where that file does.
      world: tiles('world'),
      ...(isDetailed ? { [tileset]: tiles(tileset) } : { graticule: { type: 'geojson', data: graticule() } }),
      ...overlay.sources,
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': palette.sea } },
      ...landLayers('world', palette, { parks: false }),
      ...(isDetailed ? landLayers(tileset, palette, { parks: frame.level === 'city' }) : graticuleLayers(palette)),
      ...(frame.level === 'city' ? cityLayers(tileset, palette) : []),
      ...(names === 'none'
        ? []
        : labelLayers(frame.level, { source: tileset, palette, scale: nameScale, opacity: names === 'shown' ? 1 : 0 })),
      ...overlay.layers,
    ],
  }
}

const tiles = (tileset: string) =>
  ({
    type: 'vector',
    url: tileFileUrl(tileset),
    attribution: ATTRIBUTION,
  }) as const

const graticuleLayers = (palette: MapPalette): LayerSpecification[] => [
  {
    id: 'graticule',
    type: 'line',
    source: 'graticule',
    paint: { 'line-color': palette.graticule, 'line-width': 0.8 },
  },
]

/** The net of meridians and parallels. */
function graticule(): GeoJsonData {
  const steps = (from: number, to: number, step: number) =>
    Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step)
  const meridians = steps(-180, 165, GRATICULE_DEG).map((lon) => steps(-90, 90, 5).map((lat): Position => [lon, lat]))
  const parallels = steps(-75, 75, GRATICULE_DEG).map((lat) => steps(-180, 180, 5).map((lon): Position => [lon, lat]))
  return { type: 'MultiLineString', coordinates: [...meridians, ...parallels] }
}
