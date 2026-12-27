import type { ExpressionSpecification } from 'maplibre-gl'

export const isKind = (...kinds: string[]): ExpressionSpecification => ['in', ['get', 'kind'], ['literal', kinds]]
export const isPolygon: ExpressionSpecification = ['==', ['geometry-type'], 'Polygon']
export const isLine: ExpressionSpecification = ['==', ['geometry-type'], 'LineString']
