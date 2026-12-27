import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { z } from 'zod'

/** Writes to the side and renames, so that a killed run never leaves half a file. */
export function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true })
  const aside = `${path}.${process.pid}.tmp`
  writeFileSync(aside, `${JSON.stringify(value, null, 2)}\n`)
  renameSync(aside, path)
}

export const readJson = <T>(path: string, schema: z.ZodType<T>): T =>
  schema.parse(JSON.parse(readFileSync(path, 'utf8')))

/** The result saved at `path` no longer than `maxAgeMs` ago, or the one `make` gives, saved for the next time. */
export async function saved<T>(
  path: string,
  schema: z.ZodType<T>,
  make: () => T | Promise<T>,
  maxAgeMs = Infinity,
): Promise<T> {
  const savedAt = statSync(path, { throwIfNoEntry: false })?.mtimeMs
  if (savedAt !== undefined && Date.now() - savedAt < maxAgeMs) return readJson(path, schema)
  const value = await make()
  writeJson(path, value)
  return value
}
