import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { FrameSchema, tilesetOf, type Frame } from '@mapguessr/shared'
import { z } from 'zod'

const FRAMES_FILE = fileURLToPath(new URL('../../../content/frames.json', import.meta.url))

/** The frame catalogue by id. Throws on a frame that is invalid or listed twice. */
export function loadFrames(): Map<string, Frame> {
  const list = z.array(FrameSchema).parse(JSON.parse(readFileSync(FRAMES_FILE, 'utf8')))
  const frames = new Map(list.map((frame) => [frame.id, frame]))
  if (frames.size !== list.length) throw new Error('content/frames.json lists a frame id twice')
  return frames
}

/** Leaves out the frames whose map file hasn't been made: a question on one of those would show no map. */
export function framesWithMaps(frames: ReadonlyMap<string, Frame>, tilesDir: string): Map<string, Frame> {
  return new Map([...frames].filter(([, frame]) => existsSync(join(tilesDir, `${tilesetOf(frame)}.pmtiles`))))
}
