import { setTimeout as sleep } from 'node:timers/promises'
import { describe, expect, it } from 'vitest'
import { chunks, eachLimit, oneAtATime } from '../questions/parallel.ts'

describe('eachLimit', () => {
  it('never runs more than the limit', async () => {
    let running = 0
    let most = 0
    const done: number[] = []
    await eachLimit([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      most = Math.max(most, ++running)
      await sleep(2)
      running--
      done.push(n)
    })
    expect(most).toBe(3)
    expect(done.sort()).toEqual([1, 2, 3, 4, 5, 6, 7])
  })
  it('lets running work finish after a failure and starts nothing new', async () => {
    const finished: number[] = []
    const run = eachLimit([1, 2, 3, 4], 2, async (n) => {
      if (n === 1) throw new Error('broken')
      await sleep(5)
      finished.push(n)
    })
    await expect(run).rejects.toThrow('broken')
    expect(finished).toEqual([2])
  })
})

it('oneAtATime keeps the order and survives a failure', async () => {
  const log: string[] = []
  const work = oneAtATime(async (n: number) => {
    log.push(`start ${n}`)
    await sleep(1)
    log.push(`end ${n}`)
    if (n === 1) throw new Error('broken')
    return n
  })
  const results = await Promise.allSettled([work(1), work(2)])
  expect(log).toEqual(['start 1', 'end 1', 'start 2', 'end 2'])
  expect(results.map(({ status }) => status)).toEqual(['rejected', 'fulfilled'])
})

it('chunks leaves nothing out', () => expect(chunks([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]))
