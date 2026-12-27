import type { FontId } from './fonts.ts'
import type { Theme } from './theme.ts'

/** The CSS variables that screens use. */
interface PageTokens {
  bg: string
  surface: string
  'surface-2': string
  ink: string
  'ink-soft': string
  line: string
  accent: string
  /** Text on `accent`. */
  'accent-ink': string
  good: string
  bad: string
  radius: string
  shadow: string
  'font-display': string
  'font-body': string
}

/** Only the map reads these. */
export interface MapPalette {
  /** Behind the globe, as a CSS background. */
  space: string
  sea: string
  land: string
  coast: string
  /** The effect along the sea side of every coast. */
  shore: Shore
  border: string
  graticule: string
  park: string
  buildings: string
  road: string
  roadCasing: string
  rail: string
  landText: string
  landHalo: string
  seaText: string
  seaHalo: string
  /** Gives the globe depth: a CSS background over it, and the shadows of its edge. */
  globe: { shading: string; edge: string }
  fonts: { country: FontId; place: FontId; sea: FontId }
}

/** `ripples`: thin lines that repeat the coast, as engravers drew them. `glow`: light that fades out. */
type Shore =
  { kind: 'ripples'; color: string; offsets: readonly number[] } | { kind: 'glow'; color: string; width: number }

export interface Palette {
  scheme: 'light' | 'dark'
  page: PageTokens
  map: MapPalette
}

export const PALETTES: Record<Theme, Palette> = {
  atlas: {
    scheme: 'light',
    page: {
      bg: '#e8dcc0',
      surface: '#f6eeda',
      'surface-2': '#e4d5b2',
      ink: '#2e2317',
      'ink-soft': '#5f4d38',
      line: '#bfa673',
      accent: '#82530f',
      'accent-ink': '#fff8e8',
      good: '#37622b',
      bad: '#982a1c',
      radius: '3px',
      shadow: '0 1px 0 rgb(255 250 235 / 0.7) inset, 0 3px 14px rgb(70 45 10 / 0.24)',
      'font-display': "'IM Fell English', 'Iowan Old Style', Georgia, serif",
      'font-body': "Alegreya, 'Iowan Old Style', Georgia, serif",
    },
    map: {
      space: 'radial-gradient(circle at 50% 45%, #f3e8cd 0%, #e3d3ae 62%, #c9b27f 100%)',
      sea: '#c3d0c0',
      land: '#f3e7c9',
      coast: '#4a3722',
      shore: { kind: 'ripples', color: '#6f6a4c', offsets: [2.5, 5.5, 9.5] },
      border: '#8d5a3a',
      graticule: 'rgb(106 90 56 / 0.28)',
      park: '#d5d9a8',
      buildings: '#dfc99c',
      road: '#fffaea',
      roadCasing: '#b99a68',
      rail: '#8a7350',
      landText: '#3a2a19',
      landHalo: 'rgb(246 236 209 / 0.9)',
      seaText: '#3d5a58',
      seaHalo: 'rgb(195 208 192 / 0.9)',
      globe: {
        shading:
          'radial-gradient(circle at 36% 28%, rgb(255 252 240 / 0.34), transparent 48%, rgb(74 50 20 / 0.3) 100%)',
        edge: '0 0 0 2px #4a3722, 0 0 0 6px #ecdfc0, 0 0 0 7px #8a6d3f, 0 26px 60px 6px rgb(74 50 20 / 0.42)',
      },
      fonts: { country: 'fellCaps', place: 'alegreya', sea: 'alegreyaItalic' },
    },
  },
  mission: {
    scheme: 'dark',
    page: {
      bg: '#050b12',
      surface: '#0c1824',
      'surface-2': '#132636',
      ink: '#dcf3fa',
      'ink-soft': '#93b4c4',
      line: '#28495d',
      accent: '#ffb02e',
      'accent-ink': '#1d1200',
      good: '#4fe08d',
      bad: '#ff7a6b',
      radius: '2px',
      shadow: '0 0 0 1px rgb(70 200 235 / 0.14), 0 8px 30px rgb(0 0 0 / 0.6)',
      'font-display': "'Chakra Petch', 'Eurostile', system-ui, sans-serif",
      'font-body': 'B612, system-ui, sans-serif',
    },
    map: {
      space: 'radial-gradient(circle at 50% 50%, #0b2233 0%, #050e18 55%, #02060b 100%)',
      sea: '#04101b',
      land: '#0d2535',
      coast: '#7cecff',
      shore: { kind: 'glow', color: '#1fb8dd', width: 9 },
      border: '#3d92ad',
      graticule: 'rgb(74 190 224 / 0.15)',
      park: '#0f3a3a',
      buildings: '#143347',
      road: '#2f6680',
      roadCasing: '#0a1c29',
      rail: '#25536a',
      landText: '#d8f6ff',
      landHalo: 'rgb(4 16 27 / 0.9)',
      seaText: '#6fb9d1',
      seaHalo: 'rgb(4 16 27 / 0.9)',
      globe: {
        shading: 'radial-gradient(circle at 50% 50%, transparent 62%, rgb(60 200 235 / 0.2) 100%)',
        edge: '0 0 0 1.5px #59dcff, 0 0 26px 3px rgb(47 190 230 / 0.55), 0 0 110px 18px rgb(24 120 170 / 0.4)',
      },
      fonts: { country: 'chakra', place: 'b612', sea: 'b612Italic' },
    },
  },
  clean: {
    scheme: 'light',
    page: {
      bg: '#f3f6fc',
      surface: '#ffffff',
      'surface-2': '#e6ecf8',
      ink: '#131c33',
      'ink-soft': '#515d79',
      line: '#cfd8ea',
      accent: '#2f4bf0',
      'accent-ink': '#ffffff',
      good: '#0f7a48',
      bad: '#c92a3b',
      radius: '14px',
      shadow: '0 1px 2px rgb(24 39 90 / 0.08), 0 8px 26px rgb(24 39 90 / 0.14)',
      'font-display': "'Bricolage Grotesque', system-ui, sans-serif",
      'font-body': 'Figtree, system-ui, sans-serif',
    },
    map: {
      space: 'radial-gradient(circle at 50% 40%, #ffffff 0%, #e4ecfb 60%, #cbd9f4 100%)',
      sea: '#8fcdf4',
      land: '#f8f6ea',
      coast: '#3f8fc4',
      shore: { kind: 'glow', color: '#c9ebff', width: 7 },
      border: '#a58fb8',
      graticule: 'rgb(255 255 255 / 0.3)',
      park: '#bfe6b4',
      buildings: '#e9e3d6',
      road: '#ffffff',
      roadCasing: '#cdc6b8',
      rail: '#b3adc0',
      landText: '#2a3350',
      landHalo: 'rgb(255 255 255 / 0.95)',
      seaText: '#124e79',
      seaHalo: 'rgb(173 219 247 / 0.9)',
      globe: {
        shading:
          'radial-gradient(circle at 36% 26%, rgb(255 255 255 / 0.42), transparent 46%, rgb(30 70 150 / 0.2) 100%)',
        edge: '0 0 0 3px rgb(255 255 255 / 0.9), 0 30px 70px 4px rgb(38 66 140 / 0.3)',
      },
      fonts: { country: 'bricolage', place: 'figtree', sea: 'figtreeItalic' },
    },
  },
}

/** Works on any element, so a picker can show a theme inside another one. */
export const themeCss = (): string =>
  Object.entries(PALETTES)
    .map(([theme, { scheme, page }]) => {
      const variables = Object.entries(page).map(([name, value]) => `--${name}:${value}`)
      return `[data-theme='${theme}']{color-scheme:${scheme};${variables.join(';')}}`
    })
    .join('\n')
