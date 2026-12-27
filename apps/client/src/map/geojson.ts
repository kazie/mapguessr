import type { GeoJSONSourceSpecification } from 'maplibre-gl'
import type { LatLon } from '@mapguessr/shared'
import { geodesicCircle, type Position } from './geodesy.ts'

export type GeoJsonData = Exclude<GeoJSONSourceSpecification['data'], string>

export const NOTHING: GeoJsonData = { type: 'FeatureCollection', features: [] }

/** Fill the area and draw the outline: they differ around a pole. */
export function circleData(center: LatLon, radiusKm: number): GeoJsonData {
  const { area, outline } = geodesicCircle(center, radiusKm)
  return {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [area] } },
      { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: outline } },
    ],
  }
}

export const linesData = (lines: { color: string; parts: Position[][] }[]): GeoJsonData => ({
  type: 'FeatureCollection',
  features: lines.map(({ color, parts }) => ({
    type: 'Feature',
    properties: { color },
    geometry: { type: 'MultiLineString', coordinates: parts },
  })),
})
