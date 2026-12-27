export const THEMES = ['atlas', 'mission', 'clean'] as const
export type Theme = (typeof THEMES)[number]
export const DEFAULT_THEME: Theme = 'atlas'

export const isTheme = (value: unknown): value is Theme => THEMES.some((theme) => theme === value)
