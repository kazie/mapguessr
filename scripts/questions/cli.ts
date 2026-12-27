import { join } from 'node:path'
import { SafeError } from './errors.ts'
import { writeJson } from './files.ts'
import { workDir } from './paths.ts'

/**
 * Runs a command and sets the exit code. An unexpected error may quote a question, so its text goes to a file and the
 * terminal only learns where.
 */
export async function runCommand(command: () => Promise<number>): Promise<void> {
  try {
    process.exitCode = await command()
  } catch (error) {
    if (error instanceof SafeError || isUsageError(error)) console.error(`✗ ${error.message}`)
    else reportUnexpected(error)
    process.exitCode = 1
  }
}

function reportUnexpected(error: unknown): void {
  const kind = error instanceof Error ? error.name : typeof error
  try {
    const file = join(workDir(), 'error.json')
    writeJson(file, { at: new Date().toISOString(), error: error instanceof Error ? error.stack : String(error) })
    console.error(`✗ Unexpected ${kind}. The details may hold spoilers, so they are in ${file}`)
  } catch {
    console.error(`✗ Unexpected ${kind}. The details may hold spoilers, and the work folder can't be written.`)
    console.error('  Set MAPGUESSR_WORK to a folder that can, and run it again.')
  }
}

/** From `parseArgs`: its message only repeats what was typed. */
const isUsageError = (error: unknown): error is Error =>
  error instanceof Error && 'code' in error && String(error.code).startsWith('ERR_PARSE_ARGS')

export function positiveInteger(text: string | undefined, name: string): number {
  const value = Number(text)
  if (!Number.isInteger(value) || value < 1) throw new SafeError(`${name} must be a whole number above 0`)
  return value
}

/** Ctrl+C and a kill end the process the normal way, so that running agents are stopped with it. */
export function exitOnSignals(): void {
  process.on('SIGINT', () => process.exit(130))
  process.on('SIGTERM', () => process.exit(143))
}

/** Names runs and files so that they sort by age. */
export const timestamp = (): string => new Date().toISOString().replace(/\D/g, '').slice(0, 14)
