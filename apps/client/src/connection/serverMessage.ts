import type { ServerMessage } from '@mapguessr/shared'

const MESSAGE_TYPES: ReadonlySet<unknown> = new Set(
  Object.keys({ view: true, alive: true, error: true, bye: true } satisfies Record<ServerMessage['type'], true>),
)

/** The server ships with this client, so its messages are trusted once the type is known. */
const isServerMessage = (value: unknown): value is ServerMessage =>
  typeof value === 'object' && value !== null && 'type' in value && MESSAGE_TYPES.has(value.type)

export function parseServerMessage(data: unknown): ServerMessage | undefined {
  if (typeof data !== 'string') return undefined
  try {
    const value: unknown = JSON.parse(data)
    return isServerMessage(value) ? value : undefined
  } catch {
    return undefined
  }
}
