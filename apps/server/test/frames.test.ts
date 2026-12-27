import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import { framesWithMaps, loadFrames } from '../src/frames.ts'

it('only offers frames whose map file is there', () => {
  const dir = mkdtempSync(join(tmpdir(), 'mapguessr-tiles-'))
  onTestFinished(() => rmSync(dir, { recursive: true }))
  writeFileSync(join(dir, 'world.pmtiles'), '')
  writeFileSync(join(dir, 'paris.pmtiles'), '')
  const offered = framesWithMaps(loadFrames(), dir)
  expect([...offered.keys()]).toEqual(expect.arrayContaining(['world', 'europe', 'paris']))
  expect(offered.has('london')).toBe(false)
})
