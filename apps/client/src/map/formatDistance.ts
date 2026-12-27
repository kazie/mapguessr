const whole = new Intl.NumberFormat('en', { maximumFractionDigits: 0 })

/** `850 m`, `3.4 km`, `1,240 km`. */
export function formatDistance(km: number): string {
  const meters = Math.round(km * 100) * 10
  if (meters < 1000) return `${meters} m`
  return km < 9.95 ? `${km.toFixed(1)} km` : `${whole.format(km)} km`
}
