import type { LatLon } from '@mapguessr/shared'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { WORLD } from '@/dev/fakes.ts'
import GuessMap from '@/map/GuessMap.vue'

/** As much of a map as `GuessMap` uses. Drawing needs WebGL. One pixel is one degree, from 0, 0 in the corner. */
class FakeMap {
  readonly canvas = document.createElement('canvas')
  private readonly listeners = new Map<string, (event: object) => void>()

  on(type: string, listener: (event: object) => void) {
    this.listeners.set(type, listener)
  }
  clickOn(target: Element, { lat, lon }: LatLon) {
    this.listeners.get('click')?.({
      target: this,
      originalEvent: { target },
      point: { x: lon, y: lat },
      lngLat: { lat, lng: lon },
    })
  }
  getCanvas = () => this.canvas
  getContainer = () => document.createElement('div')
  getSource = () => undefined
  project = ([x, y]: [number, number]) => ({ x, y })
  easeTo = () => {}
}

const map = vi.hoisted((): { current?: FakeMap } => ({}))
vi.mock('@/map/MapFrame.vue', () => ({
  default: {
    emits: ['ready'],
    mounted(this: { $emit: (event: string, map: unknown) => void }) {
      map.current = new FakeMap()
      this.$emit('ready', map.current)
    },
    template: '<div><slot :map="{}" /></div>',
  },
}))
vi.mock('@/map/MapMarker.vue', () => ({
  default: { name: 'MapMarker', props: ['at', 'draggable'], emits: ['drag'], template: '<i class="marker" />' },
}))

function show(disabled = false) {
  const pin = ref<LatLon | null>(null)
  const Page = defineComponent({
    setup: () => () =>
      h(GuessMap, {
        frame: WORLD,
        globe: true,
        pin: pin.value,
        circleKm: null,
        color: 0,
        disabled,
        onPin: (to: LatLon) => (pin.value = to),
      }),
  })
  const page = mount(Page)
  if (!map.current) throw new Error('The map did not start')
  return { page, pin, map: map.current }
}

describe('the pin on the map', () => {
  it('goes where you click, but stays when you click the pin itself', async () => {
    const { page, pin, map } = show()
    map.clickOn(map.canvas, { lat: 10, lon: 20 })
    expect(pin.value).toEqual({ lat: 10, lon: 20 })

    await page.vm.$nextTick()
    map.clickOn(page.get('.marker').element, { lat: 45, lon: 20 })
    expect(pin.value).toEqual({ lat: 10, lon: 20 })
  })

  it('counts at every place it is dragged over, not only where it is let go', async () => {
    const { page, pin, map } = show()
    map.clickOn(map.canvas, { lat: 10, lon: 20 })
    await page.vm.$nextTick()
    page.getComponent({ name: 'MapMarker' }).vm.$emit('drag', { lat: 11, lon: 190 })
    expect(pin.value).toEqual({ lat: 11, lon: -170 })
  })

  it('cannot be placed on a map that is not yours to use', () => {
    const { pin, map } = show(true)
    map.clickOn(map.canvas, { lat: 10, lon: 20 })
    expect(pin.value).toBeNull()
  })
})
