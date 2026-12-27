import type { Recap } from '@mapguessr/shared'
import { z } from 'zod'
import type { DB } from './db.ts'

export function saveGame(db: DB, recap: Recap): void {
  db.prepare('INSERT INTO games (id, recap) VALUES (?, ?)').run(recap.id, JSON.stringify(recap))
}

/** The `Recap` as the JSON text it was saved as: nothing on the server reads it. */
export function loadGameJson(db: DB, id: string): string | undefined {
  const row = db.prepare('SELECT recap FROM games WHERE id = ?').get(id)
  return row && z.object({ recap: z.string() }).parse(row).recap
}
