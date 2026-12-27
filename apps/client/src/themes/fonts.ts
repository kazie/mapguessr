const DIR = '/map-assets/fonts'

const LATIN =
  'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD'
const LATIN_EXT =
  'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF'

interface FontSource {
  family: string
  weight: string
  style: 'normal' | 'italic'
  /** The start of the file names, which end in `-latin.woff2` and, where the font has it, `-latin-ext.woff2`. */
  file: string
  extended: boolean
}

/** Every font the themes use, for the page and for the names on the map alike. */
const FONTS = {
  fell: { family: 'IM Fell English', weight: '400', style: 'normal', file: 'im-fell-english-400', extended: false },
  fellCaps: {
    family: 'IM Fell English SC',
    weight: '400',
    style: 'normal',
    file: 'im-fell-english-sc-400',
    extended: false,
  },
  alegreya: { family: 'Alegreya', weight: '400 800', style: 'normal', file: 'alegreya-400-800', extended: true },
  alegreyaItalic: {
    family: 'Alegreya',
    weight: '400 800',
    style: 'italic',
    file: 'alegreya-400-800-italic',
    extended: true,
  },
  chakra: { family: 'Chakra Petch', weight: '600', style: 'normal', file: 'chakra-petch-600', extended: true },
  b612: { family: 'B612', weight: '400', style: 'normal', file: 'b612-400', extended: false },
  b612Bold: { family: 'B612', weight: '700', style: 'normal', file: 'b612-700', extended: false },
  b612Italic: { family: 'B612', weight: '400', style: 'italic', file: 'b612-400-italic', extended: false },
  bricolage: {
    family: 'Bricolage Grotesque',
    weight: '400 800',
    style: 'normal',
    file: 'bricolage-grotesque-400-800',
    extended: true,
  },
  figtree: { family: 'Figtree', weight: '400 800', style: 'normal', file: 'figtree-400-800', extended: true },
  figtreeItalic: {
    family: 'Figtree',
    weight: '400 800',
    style: 'italic',
    file: 'figtree-400-800-italic',
    extended: true,
  },
} as const satisfies Record<string, FontSource>
export type FontId = keyof typeof FONTS

function files({ file, extended }: FontSource): { url: string; range: string }[] {
  const latin = { url: `${DIR}/${file}-latin.woff2`, range: LATIN }
  return extended ? [latin, { url: `${DIR}/${file}-latin-ext.woff2`, range: LATIN_EXT }] : [latin]
}

/** `@font-face` rules. Browsers fetch only the files that the visible text needs. */
export const fontFaceCss = (): string =>
  Object.values<FontSource>(FONTS)
    .flatMap((font) =>
      files(font).map(
        ({ url, range }) =>
          `@font-face{font-family:'${font.family}';font-weight:${font.weight};font-style:${font.style};` +
          `font-display:swap;src:url('${url}') format('woff2');unicode-range:${range}}`,
      ),
    )
    .join('\n')

/** The same files for a map style's `font-faces`, which must be absolute URLs. */
export const mapFontFaces = (id: FontId): { url: string; 'unicode-range': string[] }[] =>
  files(FONTS[id]).map(({ url, range }) => ({
    url: new URL(url, location.origin).href,
    'unicode-range': range.split(', '),
  }))
