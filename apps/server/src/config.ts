import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'

export const ROOT = fileURLToPath(new URL('../../../', import.meta.url))
/** Relative to the project, because `pnpm dev` and the scripts run in different folders. */
const path = z.string().transform((value) => resolve(ROOT, value))
const flag = z
  .enum(['0', '1'])
  .default('0')
  .transform((value) => value === '1')

/** `.env.example` says what each one does. */
const EnvSchema = z.object({
  PORT: z.coerce.number().int().min(0).max(65535).default(3000),
  HOST: z.string().default('0.0.0.0'),
  MAPGUESSR_DB: path.prefault('data/mapguessr.db'),
  MAPGUESSR_TILES: path.prefault('data/tiles'),
  MAPGUESSR_WORK: path.prefault('.q-work'),
  MAPGUESSR_FAKE: flag,
  MAPGUESSR_TRUST_PROXY: flag,
  MAPGUESSR_TIME_SCALE: z.coerce.number().positive().max(1).default(1),
})

export interface Config {
  port: number
  host: string
  dbPath: string
  tilesDir: string
  clientDir: string
  /** Where the scripts keep drafts, reviews and anything else with answers in it. */
  workDir: string
  /** Play the made-up questions from a database in memory. */
  fake: boolean
  trustProxy: boolean
  waitScale: number
}

/** From the environment and `.env`, where the environment wins. The server and the scripts must agree on these. */
export function loadConfig(): Config {
  const envFile = resolve(ROOT, '.env')
  if (existsSync(envFile)) process.loadEnvFile(envFile)
  return configFrom(process.env)
}

/** Throws when a variable has a value that makes no sense. */
export function configFrom(variables: NodeJS.ProcessEnv): Config {
  // An empty value in a .env file means "not set".
  const env = EnvSchema.parse(Object.fromEntries(Object.entries(variables).filter(([, value]) => value !== '')))
  return {
    port: env.PORT,
    host: env.HOST,
    dbPath: env.MAPGUESSR_DB,
    tilesDir: env.MAPGUESSR_TILES,
    clientDir: resolve(ROOT, 'apps/client/dist'),
    workDir: env.MAPGUESSR_WORK,
    fake: env.MAPGUESSR_FAKE,
    trustProxy: env.MAPGUESSR_TRUST_PROXY,
    waitScale: env.MAPGUESSR_TIME_SCALE,
  }
}
