import { describe, expect, it } from 'vitest'
import { ClientMessageSchema, DEFAULT_SETTINGS, type ClientMessage } from '../src/index.ts'

const key = 'k'.repeat(43)
/** One of each, so a new message type can't be added without being parsed here. */
const messages: { [T in ClientMessage['type']]: Extract<ClientMessage, { type: T }>[] } = {
  hello: [
    { type: 'hello', as: 'play', key },
    { type: 'hello', as: 'screen' },
  ],
  join: [{ type: 'join', name: 'Anna' }],
  leave: [{ type: 'leave' }],
  pin: [{ type: 'pin', lat: 59.3, lon: 18.1, circle: null }],
  lock: [{ type: 'lock' }],
  settings: [{ type: 'settings', settings: DEFAULT_SETTINGS }],
  kick: [{ type: 'kick', playerId: 'p1' }],
  start: [{ type: 'start' }],
  'open-map': [{ type: 'open-map' }],
  hurry: [{ type: 'hurry' }],
  next: [{ type: 'next' }],
  'to-lobby': [{ type: 'to-lobby' }],
}

describe('client messages', () => {
  it.each(Object.values(messages).flat())('accepts %o', (message) => {
    expect(ClientMessageSchema.parse(message)).toEqual(message)
  })
  it('tidies names', () => {
    expect(ClientMessageSchema.parse({ type: 'join', name: '  Anna   B ' })).toEqual({ type: 'join', name: 'Anna B' })
  })
  it.each([
    { type: 'hello', as: 'play' },
    { type: 'hello', as: 'play', key: 'short' },
    { type: 'hello', as: 'admin', key },
    { type: 'join', name: '   ' },
    { type: 'join', name: 'x'.repeat(25) },
    { type: 'pin', lat: 91, lon: 0, circle: null },
    { type: 'pin', lat: 0, lon: 181, circle: null },
    { type: 'pin', lat: 0, lon: 0, circle: 'huge' },
    { type: 'settings', settings: { ...DEFAULT_SETTINGS, rounds: 7 } },
    { type: 'cheat' },
  ])('rejects %o', (message) => {
    expect(ClientMessageSchema.safeParse(message).success).toBe(false)
  })
})
