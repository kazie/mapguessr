import { revealTimeline, type RoomView } from '@mapguessr/shared'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import { provideNow } from '@/connection/serverClock.ts'
import { findScene } from '@/dev/scenes.ts'
import GuessPhase from '@/phases/GuessPhase.vue'
import PlayScreen from '@/phases/PlayScreen.vue'

// Drawing needs WebGL. The screens only care about where the player taps.
vi.mock('@/lib/maps.ts', () => ({
  GuessMap: { name: 'GuessMap', props: ['pin', 'disabled', 'circleKm'], emits: ['pin'], template: '<div />' },
  RevealMap: { name: 'RevealMap', template: '<div />' },
}))

function viewOf(scene: string): RoomView {
  const found = findScene(scene)
  if (found?.kind !== 'room' || !found.view) throw new Error(`${scene} has no view`)
  return found.view
}

function show(view: RoomView, now = view.now) {
  const clock = ref(now)
  const sent = vi.fn()
  const Page = defineComponent({
    components: { PlayScreen },
    setup() {
      provideNow(clock)
      return { view, sent }
    },
    template: '<PlayScreen :view online @send="sent" />',
  })
  const page = mount(Page, { attachTo: document.body, global: { stubs: { RouterLink: true } } })
  return { page, clock, sent }
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('the reveal', () => {
  const view = viewOf('reveal-done')
  if (view.phase.kind !== 'reveal') throw new Error('Not a reveal')
  const { startedAt, question, results } = view.phase
  const timeline = revealTimeline(results.filter(({ pin }) => pin).length)
  const next = '.next button'

  it('shows no place, distance, score or explanation before the map does', async () => {
    const { page, clock } = show(view, startedAt)
    const text = () => page.text()
    const yourResult = '267 km off'
    const yourScore = '21,000'

    clock.value = startedAt + timeline.truthAt - 1
    await nextTick()
    for (const secret of [question.place.label, yourResult, yourScore, question.explanation]) {
      expect(text()).not.toContain(secret)
    }

    clock.value = startedAt + timeline.truthAt
    await nextTick()
    expect(text()).toContain(question.place.label)
    expect(text()).not.toContain(yourResult)

    clock.value = startedAt + timeline.pointsAt
    await nextTick()
    expect(text()).toContain(yourResult)
    expect(text()).not.toContain(yourScore)
    expect(text()).not.toContain(question.explanation)

    clock.value = startedAt + timeline.end
    await nextTick()
    expect(text()).toContain(yourScore)
    expect(text()).toContain(question.explanation)
  })

  it('names the players as their pins land, furthest first', async () => {
    const { page, clock } = show(view, startedAt)
    expect(page.findAll('.landed li')).toHaveLength(0)
    clock.value = startedAt + timeline.pinsAt + timeline.pinEach * 1.9
    await nextTick()
    expect(page.findAll('.landed li').map((row) => row.text())).toEqual(['Elif', 'Farid'])
  })

  it('lets the host move on only when the animation is over', async () => {
    const { page, clock, sent } = show(view, startedAt + timeline.end - 1)
    expect(page.get(next).attributes('disabled')).toBeDefined()
    clock.value = startedAt + timeline.end
    await nextTick()
    await page.get(next).trigger('click')
    expect(sent).toHaveBeenCalledWith({ type: 'next' })
  })

  it('gives nobody but the host a button', () => {
    expect(show(viewOf('reveal-guest')).page.find(next).exists()).toBe(false)
  })
})

describe('a hosted game with one player', () => {
  it("shows the host that player's results, not as their own", () => {
    const reveal = show(viewOf('reveal-hosted-one-player')).page.text()
    expect(reveal).toMatch(/Closest:\s*Anna/)
    expect(reveal).toContain('Standings')

    const final = show(viewOf('final-hosted-one-player')).page.text()
    expect(final).toContain('Anna scored 21,000 points.')
    expect(final).not.toContain('You scored')
  })

  it('leaves out rankings of one for someone who plays alone', () => {
    const reveal = show(viewOf('reveal-alone')).page.text()
    expect(reveal).not.toContain('Closest')
    expect(reveal).not.toContain('Standings')
    expect(show(viewOf('final-alone')).page.text()).toContain('You scored 21,000 points.')
  })
})

describe('guessing', () => {
  const lockButton = '.lock'

  it('locks in only a placed pin, and sends its last position first', async () => {
    const { page, sent } = show(viewOf('guess'))
    expect(page.get(lockButton).attributes('disabled')).toBeDefined()

    const map = page.getComponent({ name: 'GuessMap' })
    map.vm.$emit('pin', { lat: 1, lon: 1 })
    map.vm.$emit('pin', { lat: 2, lon: 2 })
    map.vm.$emit('pin', { lat: 3, lon: 3 })
    await nextTick()
    await page.get(lockButton).trigger('click')
    expect(sent.mock.calls.flat()).toEqual([
      { type: 'pin', lat: 1, lon: 1, circle: null },
      { type: 'pin', lat: 3, lon: 3, circle: null },
      { type: 'lock' },
    ])
  })

  it('sends the pin again after a lost connection, because the server may have missed it', async () => {
    vi.useFakeTimers()
    const view = viewOf('guess-pinned')
    if (view.phase.kind !== 'guess') throw new Error('Not guessing')
    const page = mount(GuessPhase, {
      props: { view, phase: view.phase, online: false },
      global: { stubs: { TimerBar: true } },
    })
    page.getComponent({ name: 'GuessMap' }).vm.$emit('pin', { lat: 5, lon: 6 })
    const sentOffline = page.emitted('send')?.length
    await page.setProps({ online: true })
    vi.runAllTimers()
    expect(page.emitted('send')?.slice(sentOffline)).toEqual([[{ type: 'pin', lat: 5, lon: 6, circle: null }]])
    vi.useRealTimers()
  })

  it('shows the pin that counts once it is locked, wherever it was dragged meanwhile', async () => {
    const view = viewOf('guess-pinned')
    const { phase } = view
    if (phase.kind !== 'guess' || !phase.yourPin || !view.youId) throw new Error('No pin')
    const page = mount(GuessPhase, { props: { view, phase, online: true }, global: { stubs: { TimerBar: true } } })
    const map = page.getComponent({ name: 'GuessMap' })
    await page.get(lockButton).trigger('click')
    expect(map.props('disabled')).toBe(true)

    // The connection breaks before the answer, which gives the map back, and the player moves the pin.
    await page.setProps({ online: false })
    expect(map.props('disabled')).toBe(false)
    map.vm.$emit('pin', { lat: 50, lon: 60 })
    await page.setProps({ online: true, phase: { ...phase, lockedIds: [...phase.lockedIds, view.youId] } })
    expect(map.props('pin')).toMatchObject({ lat: phase.yourPin.lat, lon: phase.yourPin.lon })
  })

  it('gives late joiners a map they cannot use', () => {
    const { page } = show(viewOf('guess-late-joiner'))
    expect(page.getComponent({ name: 'GuessMap' }).props('disabled')).toBe(true)
    expect(page.find(lockButton).exists()).toBe(false)
    expect(page.text()).toContain('You play from the next question')
  })

  it('offers circles only when they are on', () => {
    expect(show(viewOf('guess-circles')).page.text()).toContain('Circle around your pin')
    expect(show(viewOf('guess-pinned')).page.text()).not.toContain('Circle around your pin')
  })
})

describe('the lobby', () => {
  it('sends only what the host changed, so that quick changes cannot undo each other', async () => {
    const { page, sent } = show(viewOf('lobby-host'))
    await page.get('input[value="nordics"]').setValue(true)
    await page.get('input[value="hard"]').setValue(true)
    expect(sent.mock.calls.flat()).toEqual([
      { type: 'settings', settings: { region: 'nordics' } },
      { type: 'settings', settings: { difficulty: 'hard' } },
    ])
  })

  it('shows everyone else the choices without controls', () => {
    const { page } = show(viewOf('lobby-guest'))
    expect(page.find('.settings input').exists()).toBe(false)
    expect(page.get('.settings').text()).toContain('Mixed')
    expect(page.text()).not.toContain('Remove')
  })

  it('removes a player only after a second tap', async () => {
    const { page, sent } = show(viewOf('lobby-host'))
    await page.get('[aria-label="Remove Björn"]').trigger('click')
    expect(sent).not.toHaveBeenCalled()
    const confirm = page
      .findAll('.players button')
      .find((button) => button.text() === 'Remove' && !button.attributes('aria-label'))
    await confirm?.trigger('click')
    expect(sent).toHaveBeenCalledWith({ type: 'kick', playerId: 'p2' })
  })

  it('cannot start without players or without questions', () => {
    const start = '.start button'
    expect(show(viewOf('lobby-hosted-empty')).page.get(start).attributes('disabled')).toBeDefined()
    expect(show(viewOf('lobby-none-matching')).page.get(start).attributes('disabled')).toBeDefined()
    expect(show(viewOf('lobby-host')).page.get(start).attributes('disabled')).toBeUndefined()
  })
})
