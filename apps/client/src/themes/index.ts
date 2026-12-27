import { readonly, ref, type Ref } from 'vue'
import { readStored, writeStored } from '@/lib/storage.ts'
import { fontFaceCss } from './fonts.ts'
import { themeCss } from './palettes.ts'
import { DEFAULT_THEME, isTheme, type Theme } from './theme.ts'

export { pinColor } from './pinColors.ts'
export { THEMES, type Theme } from './theme.ts'

const STORAGE_KEY = 'mapguessr:theme'

const saved = readStored(STORAGE_KEY)
const theme = ref(isTheme(saved) ? saved : DEFAULT_THEME)

function show(): void {
  document.documentElement.dataset.theme = theme.value
}

const style = document.createElement('style')
style.textContent = `${fontFaceCss()}\n${themeCss()}`
document.head.prepend(style)
show()

export function useTheme(): { theme: Readonly<Ref<Theme>>; setTheme: (next: Theme) => void } {
  return {
    theme: readonly(theme),
    setTheme(next) {
      theme.value = next
      writeStored(STORAGE_KEY, next)
      show()
    },
  }
}
