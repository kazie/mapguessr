import type { Map as MapLibreMap } from 'maplibre-gl'
import { ref, watch, type Ref, type ShallowRef } from 'vue'
import { markScale } from './camera.ts'
import { viewportOf } from './mapCamera.ts'

/** How large pins and names should be. The components' styles read it as `--mark-scale`. */
export function useMarkScale(map: Readonly<ShallowRef<MapLibreMap | null>>): Readonly<Ref<number>> {
  const scale = ref(1)
  watch(map, (ready) => {
    if (!ready) return
    const measure = () => (scale.value = markScale(viewportOf(ready)))
    measure()
    ready.on('resize', measure)
  })
  return scale
}
