import { expect, it } from 'vitest'
import { formatDistance } from '@/map/formatDistance.ts'

it.each([
  [0, '0 m'],
  [0.0149, '10 m'],
  [0.85, '850 m'],
  [0.996, '1.0 km'],
  [3.44, '3.4 km'],
  [9.96, '10 km'],
  [1239.6, '1,240 km'],
])('%d km reads as %s', (km, text) => {
  expect(formatDistance(km)).toBe(text)
})
