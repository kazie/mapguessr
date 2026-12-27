import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'

export type DB = DatabaseSync

const MIGRATIONS = fileURLToPath(new URL('../migrations/', import.meta.url))

/** Creates the file if needed and brings it up to date. */
export function openDb(path: string): DB {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  // The question pipeline writes while the game runs: WAL and a timeout let both work.
  // NORMAL doesn't wait for the disk on every write, so a new question reaches a full room at once. After a power cut the
  // last few writes can be gone, but the file is intact.
  db.exec(
    'PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON',
  )
  migrate(db)
  return db
}

export function transaction<T>(db: DB, work: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

/** Runs the migrations this file hasn't had yet, in order of their names. `user_version` counts them. */
function migrate(db: DB): void {
  const files = readdirSync(MIGRATIONS)
    .filter((name) => name.endsWith('.sql'))
    .sort()
  transaction(db, () => {
    const { user_version: done } = z.object({ user_version: z.number() }).parse(db.prepare('PRAGMA user_version').get())
    for (const name of files.slice(done)) db.exec(readFileSync(join(MIGRATIONS, name), 'utf8'))
    db.exec(`PRAGMA user_version = ${Math.max(done, files.length)}`)
  })
}
