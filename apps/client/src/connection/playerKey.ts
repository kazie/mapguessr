import { KEY_RE } from '@mapguessr/shared'
import { readStored, writeStored } from '@/lib/storage.ts'

const STORAGE_KEY = 'mapguessr.key'
const KEY_BYTES = 32

let current: string | undefined

/** This browser's secret. The server uses it to give a seat back and to know which questions were seen here. */
export function playerKey(): string {
  current ??= storedKey() ?? createKey()
  return current
}

function storedKey(): string | undefined {
  const stored = readStored(STORAGE_KEY)
  return stored !== null && KEY_RE.test(stored) ? stored : undefined
}

function createKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(KEY_BYTES))
  const key = btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
  writeStored(STORAGE_KEY, key)
  return key
}
