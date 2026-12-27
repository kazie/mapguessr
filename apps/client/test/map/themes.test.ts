import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { MAX_PLAYERS } from '@mapguessr/shared'
import { beforeEach, describe, expect, it } from 'vitest'
import { fontFaceCss } from '@/themes/fonts.ts'
import { THEMES, useTheme } from '@/themes/index.ts'
import { PALETTES } from '@/themes/palettes.ts'
import { PIN_COLORS } from '@/themes/pinColors.ts'

type Rgb = [number, number, number]
const rgb = (hex: string): Rgb => {
  const [r = NaN, g = NaN, b = NaN] = (hex.match(/[0-9a-f]{2}/gi) ?? []).map((part) => parseInt(part, 16) / 255)
  return [r, g, b]
}
const linear = (channel: number) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)

/** https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, b] = rgb(hex).map(linear)
    return 0.2126 * (r ?? NaN) + 0.7152 * (g ?? NaN) + 0.0722 * (b ?? NaN)
  }
  const [dark = NaN, light = NaN] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (light + 0.05) / (dark + 0.05)
}

/** How different two colours look: the distance in OKLab, https://bottosson.github.io/posts/oklab/ */
function difference(a: string, b: string): number {
  const oklab = (hex: string) => {
    const [r, g, b] = rgb(hex).map(linear) as Rgb
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ]
  }
  const other = oklab(b)
  return Math.hypot(...oklab(a).map((value, i) => value - (other[i] ?? NaN)))
}
const closestPair = (colors: readonly string[]) =>
  Math.min(...colors.flatMap((a, i) => colors.slice(i + 1).map((b) => difference(a, b))))

describe.each(THEMES)('%s', (theme) => {
  const { page, map } = PALETTES[theme]

  it('has readable text everywhere (WCAG AA)', () => {
    for (const background of [page.bg, page.surface, page['surface-2']]) {
      for (const text of [page.ink, page['ink-soft'], page.good, page.bad, page.accent]) {
        expect(contrast(text, background), `${text} on ${background}`).toBeGreaterThanOrEqual(4.5)
      }
    }
    expect(contrast(page['accent-ink'], page.accent)).toBeGreaterThanOrEqual(4.5)
  })

  it('has readable names on the map', () => {
    expect(contrast(map.landText, map.land)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(map.seaText, map.sea)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('PIN_COLORS', () => {
  it('has one for every player, none alike', () => {
    expect(PIN_COLORS.length).toBeGreaterThanOrEqual(MAX_PLAYERS)
    expect(closestPair(PIN_COLORS)).toBeGreaterThan(0.1)
  })

  it('gives a small group clearly different ones', () => {
    expect(closestPair(PIN_COLORS.slice(0, 8))).toBeGreaterThan(0.22)
  })
})

describe('fonts', () => {
  it('are all in the game itself', () => {
    const urls = [...fontFaceCss().matchAll(/url\('([^']+)'\)/g)].map(([, url]) => url ?? '')
    expect(urls.length).toBeGreaterThan(0)
    for (const url of urls) expect(existsSync(join(import.meta.dirname, '../../public', url)), url).toBe(true)
  })
})

describe('useTheme', () => {
  beforeEach(() => useTheme().setTheme('atlas'))

  it('changes the page and every other user of the theme', () => {
    const { theme } = useTheme()
    useTheme().setTheme('mission')
    expect(theme.value).toBe('mission')
    expect(document.documentElement.dataset.theme).toBe('mission')
  })

  it('remembers the choice in this browser', () => {
    useTheme().setTheme('clean')
    expect(Object.values(localStorage)).toContain('clean')
  })
})
