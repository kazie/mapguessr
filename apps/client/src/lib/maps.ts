import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { defineAsyncComponent, type Component } from 'vue'
import MapCodeFailed from '@/map/MapCodeFailed.vue'

/** MapLibre starts its worker from this file. Without it the map stays empty, so a map counts as loaded only with it. */
async function downloadWorker(): Promise<void> {
  const response = await fetch(workerUrl)
  if (!response.ok) throw new Error(`The map's worker did not load: ${response.status}`)
  await response.arrayBuffer()
}

/** The map library is most of the download, so the first page doesn't wait for it. */
const loadGuessMap = () => withWorker(import('@/map/GuessMap.vue'))
const loadRevealMap = () => withWorker(import('@/map/RevealMap.vue'))

async function withWorker<T extends { default: Component }>(component: Promise<T>): Promise<T> {
  const [loaded] = await Promise.all([component, downloadWorker()])
  return loaded
}

/** A map that arrives after all still takes the place of the message. */
const onFailure = { errorComponent: MapCodeFailed, timeout: 20_000 }

export const GuessMap = defineAsyncComponent({ loader: loadGuessMap, ...onFailure })
export const RevealMap = defineAsyncComponent({ loader: loadRevealMap, ...onFailure })

/** Fetches the maps while people wait in the lobby. A failure shows up when a map is needed, not here. */
export function preloadMaps(): void {
  void Promise.allSettled([loadGuessMap(), loadRevealMap()])
}
