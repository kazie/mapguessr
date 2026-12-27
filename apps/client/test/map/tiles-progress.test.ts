import { describe, expect, it } from 'vitest'
import { nextProgress, type TilesEvent, type TilesProgress } from '@/map/tilesProgress.ts'

const loaded: TilesEvent = { kind: 'loaded' }
const failed: TilesEvent = { kind: 'failed', isSettled: false }
const lastFailed: TilesEvent = { kind: 'failed', isSettled: true }

const after = (...events: TilesEvent[]) => events.reduce<TilesProgress>(nextProgress, 'loading')

describe('nextProgress', () => {
  it('fails when the file itself does not load', () => {
    expect(after(lastFailed)).toBe('failed')
  })

  it('fails when every tile failed, but not before the last one', () => {
    expect(after(failed, failed)).toBe('loading')
    expect(after(failed, failed, lastFailed)).toBe('failed')
  })

  it('does not fail for one lost tile among others, whichever comes first', () => {
    expect(after(failed, loaded, loaded)).toBe('shown')
    expect(after(loaded, loaded, lastFailed)).toBe('shown')
  })

  it('recovers when tiles arrive', () => {
    expect(after(lastFailed, loaded)).toBe('shown')
  })
})
