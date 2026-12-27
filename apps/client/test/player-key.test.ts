import { KEY_RE } from '@mapguessr/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/** A fresh copy of the module, as after a page load. */
async function loadPage() {
  vi.resetModules()
  const { playerKey } = await import('@/connection/playerKey.ts')
  return playerKey
}

beforeEach(() => localStorage.clear())
afterEach(() => vi.unstubAllGlobals())

describe('the key of this browser', () => {
  it('is one the server accepts, and stays the same after a reload', async () => {
    const key = (await loadPage())()
    expect(key).toMatch(KEY_RE)
    expect((await loadPage())()).toBe(key)
  })

  it('differs between browsers', async () => {
    const key = (await loadPage())()
    localStorage.clear()
    expect((await loadPage())()).not.toBe(key)
  })

  it('replaces a stored value the server would refuse', async () => {
    const playerKey = await loadPage()
    playerKey()
    for (const name of Object.keys(localStorage)) localStorage.setItem(name, 'broken')
    expect((await loadPage())()).toMatch(KEY_RE)
  })

  it('lasts as long as the page when storage is blocked', async () => {
    const blocked = () => {
      throw new DOMException('Blocked', 'SecurityError')
    }
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
    const playerKey = await loadPage()
    expect(playerKey()).toMatch(KEY_RE)
    expect(playerKey()).toBe(playerKey())
  })
})
