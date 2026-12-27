import type { Map as MapLibreMap } from 'maplibre-gl'
import { computed, ref, type ComputedRef } from 'vue'
import { nextProgress, type TilesEvent, type TilesProgress } from './tilesProgress.ts'

interface TilesWatch {
  hasFailed: ComputedRef<boolean>
  /** Call this before the map loads anything. */
  follow: (map: MapLibreMap) => void
  /** Forgets what happened so far. */
  restart: () => void
}

/** Tells whether the tiles of `source` are missing altogether. */
export function useTilesProgress(source: string): TilesWatch {
  const progress = ref<TilesProgress>('loading')

  const record = (event: TilesEvent) => (progress.value = nextProgress(progress.value, event))

  function follow(map: MapLibreMap): void {
    map.on('sourcedata', ({ sourceId, tile }) => {
      if (tile && sourceId === source) record({ kind: 'loaded' })
    })
    map.on('error', (event) => {
      // MapLibre stops logging errors once something listens for them.
      console.error(event.error)
      if ('sourceId' in event && event.sourceId === source) {
        record({ kind: 'failed', isSettled: map.isSourceLoaded(source) === true })
      }
    })
  }

  return { hasFailed: computed(() => progress.value === 'failed'), follow, restart: () => (progress.value = 'loading') }
}
