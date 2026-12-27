import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { runCommand } from '../questions/cli.ts'
import { ROOT } from '@mapguessr/server/config.ts'
import { workDir } from '../questions/paths.ts'
import { tempDir } from './fixtures.ts'

let dir: string
let printed: string[]
beforeEach(() => {
  dir = tempDir()
  printed = []
  vi.spyOn(console, 'error').mockImplementation((line: string) => void printed.push(line))
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  process.exitCode = 0
})
const fail = () => Promise.reject(new TypeError('The goose is in Mudville'))

it('keeps the text of an unexpected error out of the terminal', async () => {
  vi.stubEnv('MAPGUESSR_WORK', dir)
  await runCommand(fail)
  expect(process.exitCode).toBe(1)
  expect(printed.join()).toContain('Unexpected TypeError')
  expect(printed.join()).not.toContain('Mudville')
  expect(readFileSync(join(dir, 'error.json'), 'utf8')).toContain('Mudville')
})
it('still says what failed when the details cannot be saved', async () => {
  const file = join(dir, 'not-a-folder')
  writeFileSync(file, '')
  vi.stubEnv('MAPGUESSR_WORK', file)
  await runCommand(fail)
  expect(process.exitCode).toBe(1)
  expect(printed.join()).toContain('Unexpected TypeError')
  expect(printed.join()).not.toContain('Mudville')
})
it('works in the repository unless told otherwise', () => {
  vi.stubEnv('MAPGUESSR_WORK', '')
  expect(workDir()).toBe(join(ROOT, '.q-work'))
  vi.stubEnv('MAPGUESSR_WORK', 'elsewhere')
  expect(workDir()).toBe(join(ROOT, 'elsewhere'))
})
