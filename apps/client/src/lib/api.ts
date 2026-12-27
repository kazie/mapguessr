import type { Recap } from '@mapguessr/shared'
import { playerKey } from '@/connection/playerKey.ts'

type Reply = { ok: true; body: unknown } | { ok: false; status: number | null; problem: string }

const OFFLINE = 'The game could not be reached. Check your connection and try again.'

/** On a connection that died silently a request would otherwise stay on its way for minutes. */
const TIMEOUT_MS = 10_000

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null

/** A refusal carries the server's own words, which are written for players. */
async function request(path: string, init?: RequestInit): Promise<Reply> {
  try {
    const response = await fetch(path, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) })
    const body: unknown = await response.json()
    if (response.ok) return { ok: true, body }
    const said = isObject(body) && 'error' in body && typeof body.error === 'string' ? body.error : OFFLINE
    return { ok: false, status: response.status, problem: said }
  } catch {
    return { ok: false, status: null, problem: OFFLINE }
  }
}

export const isReachable = async (): Promise<boolean> => (await request('/api/health')).ok

export async function createRoom(): Promise<{ code: string } | { problem: string }> {
  const reply = await request('/api/rooms', { method: 'POST' })
  if (!reply.ok) return { problem: reply.problem }
  const { body } = reply
  return isObject(body) && 'code' in body && typeof body.code === 'string' ? { code: body.code } : { problem: OFFLINE }
}

/** Resolves to what is wrong with the code, or null when there is such a room. */
export async function checkRoom(code: string): Promise<string | null> {
  const reply = await request(`/api/rooms/${encodeURIComponent(code)}`)
  if (!reply.ok) return reply.problem
  return isObject(reply.body) && 'exists' in reply.body && reply.body.exists === true
    ? null
    : `There is no game ${code}.`
}

export type RecapResult = { kind: 'found'; recap: Recap } | { kind: 'missing' } | { kind: 'failed'; problem: string }

/** The server ships with this client, so a recap is trusted once it looks like one. */
const isRecap = (value: unknown): value is Recap => isObject(value) && 'rounds' in value && Array.isArray(value.rounds)

export async function fetchRecap(id: string): Promise<RecapResult> {
  const reply = await request(`/api/games/${encodeURIComponent(id)}`)
  if (reply.ok) return isRecap(reply.body) ? { kind: 'found', recap: reply.body } : { kind: 'failed', problem: OFFLINE }
  return reply.status === 404 ? { kind: 'missing' } : { kind: 'failed', problem: reply.problem }
}

/** Resolves to what went wrong, or null once the report is in. */
export async function sendDispute(questionId: string, message: string): Promise<string | null> {
  const reply = await request(`/api/questions/${encodeURIComponent(questionId)}/disputes`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ key: playerKey(), message }),
  })
  return reply.ok ? null : reply.problem
}
