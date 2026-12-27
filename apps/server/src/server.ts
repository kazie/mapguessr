import { once } from 'node:events'
import { createServer } from 'node:http'
import { getRequestListener } from '@hono/node-server'
import type { Frame } from '@mapguessr/shared'
import { createApp } from './app.ts'
import type { Config } from './config.ts'
import type { DB } from './db.ts'
import { Rooms } from './rooms.ts'
import { serveSockets } from './sockets.ts'

/** How long running requests get to finish when the server stops. */
const FINISH_MS = 2000

export interface ServerOptions extends Omit<Config, 'dbPath' | 'workDir' | 'fake'> {
  db: DB
  frames: ReadonlyMap<string, Frame>
}

export interface RunningServer {
  port: number
  /** Stops the games and closes every connection. The database stays open: it belongs to the caller. */
  stop(): Promise<void>
}

/** Resolves once it accepts connections. */
export async function startServer(options: ServerOptions): Promise<RunningServer> {
  const { db, frames, waitScale, trustProxy, tilesDir, clientDir } = options
  const rooms = new Rooms({ db, frames, waitScale })
  const app = createApp({ db, rooms, tilesDir, clientDir, trustProxy })
  const server = createServer(getRequestListener(app.fetch))
  const closeSockets = serveSockets(server, { rooms, trustProxy })

  server.listen(options.port, options.host)
  await once(server, 'listening')
  const address = server.address()

  return {
    port: typeof address === 'object' && address ? address.port : options.port,
    async stop() {
      rooms.stop()
      const closed = once(server, 'close')
      server.close()
      closeSockets()
      const impatient = setTimeout(() => server.closeAllConnections(), FINISH_MS)
      await closed
      clearTimeout(impatient)
    },
  }
}
