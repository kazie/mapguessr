import { hash } from 'node:crypto'
import { z } from 'zod'

const KeyHashSchema = z
  .string()
  .regex(/^[0-9a-f]{64}$/)
  .brand<'KeyHash'>()
/** What the server keeps of a browser's secret key. */
export type KeyHash = z.infer<typeof KeyHashSchema>

export const hashKey = (key: string): KeyHash => KeyHashSchema.parse(hash('sha256', key))
