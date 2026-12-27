import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { parseArgs, promisify } from 'node:util'
import { loadConfig } from '@mapguessr/server/config.ts'
import { loadFrames } from '@mapguessr/server/frames.ts'
import { rad, tilesetOf, type Bbox, type Frame } from '@mapguessr/shared'
import { z } from 'zod'
import { eachLimit } from './questions/parallel.ts'

const BUILD_INDEX = 'https://build-metadata.protomaps.dev/builds.json'
const BUILDS = 'https://build.protomaps.com'
const PARALLEL = 3

export interface Extract {
  tileset: string
  /** Null for the whole world. */
  bbox: Bbox | null
  /** The first zoom whose file is within `maxBytes` wins, else the last one. */
  zooms: readonly [mostDetailed: number, ...less: number[]]
  maxBytes: number
}

const WORLD: Extract = { tileset: tilesetOf({ id: 'world', level: 'world' }), bbox: null, zooms: [6], maxBytes: 60e6 }

interface Recipe extends Pick<Extract, 'zooms' | 'maxBytes'> {
  /** Share of the frame's size added on every side, for panning and for pins at its edge. */
  margin: number
  /** Each side covers at least this many times the other. */
  reach: number
}

const COUNTRY: Recipe = { zooms: [10, 9, 8, 7], maxBytes: 40e6, margin: 0.1, reach: 0 }
/**
 * Outside a country's file the world file looks the same, but outside a city's file the streets stop. So a city's file
 * also covers what a tall phone and a wide TV show around the frame. Big cities may be large, because small streets only
 * come with the most detailed zoom.
 */
const CITY: Recipe = { zooms: [14, 13, 12], maxBytes: 70e6, margin: 0.35, reach: 1.7 }

/** The map files the frames are drawn from, once each. */
export function planExtracts(frames: Iterable<Pick<Frame, 'id' | 'level' | 'bbox'>>): Extract[] {
  const extracts = new Map<string, Extract>()
  for (const frame of frames) {
    const extract = extractFor(frame)
    extracts.set(extract.tileset, extract)
  }
  return [...extracts.values()]
}

function extractFor({ id, level, bbox }: Pick<Frame, 'id' | 'level' | 'bbox'>): Extract {
  const tileset = tilesetOf({ id, level })
  if (tileset === WORLD.tileset) return WORLD
  const { zooms, maxBytes, ...room } = level === 'city' ? CITY : COUNTRY
  return { tileset, bbox: withRoom(bbox, room), zooms, maxBytes }
}

function withRoom([west, south, east, north]: Bbox, { margin, reach }: Pick<Recipe, 'margin' | 'reach'>): Bbox {
  /** A degree of latitude takes this many times more room on the map than a degree of longitude. */
  const stretch = 1 / Math.cos(rad((south + north) / 2))
  const width = east - west
  const height = (north - south) * stretch
  const extraWidth = (Math.max(width, height * reach) - width) / 2 + width * margin
  const extraHeight = ((Math.max(height, width * reach) - height) / 2 + height * margin) / stretch
  // pmtiles can't cut across the date line. The world file covers what is lost.
  return [
    Math.max(-180, west - extraWidth),
    Math.max(-85, south - extraHeight),
    Math.min(180, east + extraWidth),
    Math.min(85, north + extraHeight),
  ]
}

const BYTE_UNITS = { B: 1, kB: 1e3, MB: 1e6, GB: 1e9 } as const

/** Reads the size out of what `pmtiles extract` logs; it has no machine-readable output. */
export function archiveSize(log: string): number {
  const [, amount, unit] = /archive size of ([\d.]+) (B|kB|MB|GB)\b/.exec(log) ?? []
  if (!amount || !isByteUnit(unit)) throw new Error(`No archive size in the output of pmtiles:\n${log}`)
  return Number(amount) * BYTE_UNITS[unit]
}
const isByteUnit = (unit: string | undefined): unit is keyof typeof BYTE_UNITS =>
  unit !== undefined && unit in BYTE_UNITS

const run = promisify(execFile)

async function pmtilesExtract(source: string, target: string, { bbox }: Extract, maxZoom: number, dryRun: boolean) {
  const args = ['extract', source, target, `--maxzoom=${maxZoom}`]
  if (bbox) args.push(`--bbox=${bbox.join(',')}`)
  if (dryRun) args.push('--dry-run')
  const { stdout, stderr } = await run('pmtiles', args, { maxBuffer: 64e6 })
  return stdout + stderr
}

async function chooseZoom(source: string, target: string, extract: Extract): Promise<number> {
  const [first, ...rest] = extract.zooms
  let chosen = first
  for (const next of rest) {
    if (archiveSize(await pmtilesExtract(source, target, extract, chosen, true)) <= extract.maxBytes) break
    chosen = next
  }
  return chosen
}

/** An interrupted run leaves only a `.partial` file, which the next run replaces. */
async function cut(source: string, outDir: string, extract: Extract): Promise<string> {
  const target = join(outDir, `${extract.tileset}.pmtiles`)
  const partial = `${target}.partial`
  const maxZoom = await chooseZoom(source, partial, extract)
  await rm(partial, { force: true })
  await pmtilesExtract(source, partial, extract, maxZoom, false)
  await rename(partial, target)
  return `${extract.tileset}: ${megabytes((await stat(target)).size)}, zoom ${maxZoom}`
}

const BuildIndexSchema = z.array(z.object({ key: z.string().regex(/^\d{8}\.pmtiles$/) })).min(1)

async function newestBuild(): Promise<string> {
  const response = await fetch(BUILD_INDEX)
  if (!response.ok) throw new Error(`${BUILD_INDEX} answered ${response.status}`)
  const keys = BuildIndexSchema.parse(await response.json()).map(({ key }) => key)
  return `${BUILDS}/${keys.sort().at(-1)}`
}

const megabytes = (bytes: number): string => `${(bytes / 1e6).toFixed(1)} MB`

async function reportTotal(outDir: string): Promise<void> {
  const files = (await readdir(outDir)).filter((name) => name.endsWith('.pmtiles'))
  const sizes = await Promise.all(files.map(async (name) => (await stat(join(outDir, name))).size))
  console.log(`${files.length} map files, ${megabytes(sizes.reduce((sum, size) => sum + size, 0))} in all`)
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({ options: { force: { type: 'boolean' } }, allowPositionals: true })
  const outDir = loadConfig().tilesDir
  const catalogue = loadFrames()
  const unknown = positionals.filter((id) => !catalogue.has(id))
  if (unknown.length) throw new Error(`Not in content/frames.json: ${unknown.join(', ')}`)

  const wanted = [...catalogue.values()].filter(({ id }) => !positionals.length || positionals.includes(id))
  const missing = planExtracts(wanted).filter(
    ({ tileset }) => values.force || !existsSync(join(outDir, `${tileset}.pmtiles`)),
  )
  await mkdir(outDir, { recursive: true })
  if (missing.length) {
    const source = await newestBuild()
    console.log(`Cutting ${missing.length} map files from ${source}`)
    await eachLimit(missing, PARALLEL, async (extract) => {
      try {
        console.log(await cut(source, outDir, extract))
      } catch (error) {
        // One failure doesn't stop the others.
        process.exitCode = 1
        console.error(error instanceof Error ? error.message : error)
      }
    })
  }
  await reportTotal(outDir)
}

if (import.meta.main) await main()
