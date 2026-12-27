import { mount } from '@vue/test-utils'
import type { Map as MapLibreMap } from 'maplibre-gl'
import { expect, it } from 'vitest'
import { defineComponent, nextTick, onMounted, ref, shallowRef, useTemplateRef } from 'vue'
import { useLabelLayout } from '@/map/useLabelLayout.ts'

const SCREEN = { clientWidth: 400, clientHeight: 300 }
const PLACE = { lat: 150, lon: 170 }

/** As much of a map as the layout uses, with every place at the right edge of the screen. */
const fakeMap = {
  on: () => {},
  off: () => {},
  getContainer: () => SCREEN,
  getCenter: () => ({ lat: 0, lng: 0 }),
  getZoom: () => 1,
  project: () => ({ x: 390, y: 150 }),
} as unknown as MapLibreMap

/** Like `MapMarker`: what it holds has no size before it is in the map. */
const MapMark = {
  setup() {
    const element = useTemplateRef<HTMLElement>('element')
    onMounted(() => {
      const label = element.value?.firstElementChild
      if (label) Object.defineProperties(label, { offsetWidth: { value: 90 }, offsetHeight: { value: 20 } })
    })
  },
  template: '<div ref="element"><slot /></div>',
}

it('places a label that has just appeared by its real size', async () => {
  const isShown = ref(false)
  const Page = defineComponent({
    components: { MapMark },
    setup() {
      const label = useTemplateRef<HTMLElement>('label')
      const placements = useLabelLayout(shallowRef(fakeMap), {
        onGlobe: false,
        reserved: () => [],
        labels: () =>
          isShown.value && label.value
            ? [{ id: 'a', at: PLACE, mark: { x: -5, y: -5, width: 10, height: 10 }, element: label.value }]
            : [],
      })
      return { isShown, placements }
    },
    template: '<MapMark v-if="isShown"><p ref="label" /></MapMark>',
  })
  const page = mount(Page)
  isShown.value = true
  await nextTick()
  await nextTick()
  expect(page.vm.placements.get('a')?.x).toBeLessThan(-90)
})
