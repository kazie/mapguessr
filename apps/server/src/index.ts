import { existsSync } from 'node:fs'
import { loadConfig } from './config.ts'
import { openDb } from './db.ts'
import { loadFakeQuestions } from './fake.ts'
import { framesWithMaps, loadFrames } from './frames.ts'
import { insertQuestion, listQuestions } from './questions.ts'
import { startServer } from './server.ts'

const config = loadConfig()
const db = openDb(config.fake ? ':memory:' : config.dbPath)
if (config.fake) for (const question of loadFakeQuestions()) insertQuestion(db, question)

const frames = framesWithMaps(loadFrames(), config.tilesDir)
const active = listQuestions(db, 'active')
const unplayable = active.filter(({ frameId }) => !frames.has(frameId)).length

const server = await startServer({ ...config, db, frames })
console.log(`Mapguessr runs on http://localhost:${server.port} with ${active.length} questions`)
if (unplayable)
  console.warn(`${unplayable} questions have no map, so they are never asked: run "pnpm tiles" and restart`)
if (!existsSync(config.clientDir)) console.warn('The client is not built: run "pnpm build", or "pnpm dev" to develop')

async function stop() {
  await server.stop()
  db.close()
  process.exit()
}
process.once('SIGINT', stop)
process.once('SIGTERM', stop)
