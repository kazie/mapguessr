import { chmodSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { claudeAgents, parseReply } from '../questions/agents.ts'
import { SafeError, UsageLimitError } from '../questions/errors.ts'
import { tempDir } from './fixtures.ts'

const Answer = z.object({ word: z.string() })
const reply = (changes: object) =>
  parseReply(JSON.stringify({ is_error: false, subtype: 'success', total_cost_usd: 0.5, ...changes }), Answer)

describe('parseReply', () => {
  it('reads the answer and the cost', () => {
    expect(reply({ structured_output: { word: 'goose' } })).toEqual({
      value: { word: 'goose' },
      costUsd: 0.5,
    })
  })
  it('counts the cost of a session without a usable answer', () => {
    expect(reply({ structured_output: { word: 7 } })).toEqual({ value: null, costUsd: 0.5 })
    expect(reply({ is_error: true, subtype: 'error_max_turns' }).value).toBeNull()
  })
  it('recognises a usage limit and shows only when it lifts', () => {
    const result = "You've hit your session limit · resets 4:20am (Europe/Stockholm)"
    const limited = () => reply({ is_error: true, result: `The silo is in Mudville. ${result}` })
    expect(limited).toThrow(UsageLimitError)
    expect(limited).toThrow('Claude usage limit reached; resets 4:20am (Europe/Stockholm)')
  })
  it.each(["You've reached your weekly limit · resets Monday", 'Claude AI usage limit reached|1798340400'])(
    'recognises %s',
    (result) => expect(() => reply({ is_error: true, result })).toThrow(UsageLimitError),
  )
  it('does not take another limit for the usage limit', () => {
    const result = 'Prompt is too long: 210000 tokens exceeds the context limit of 200000'
    expect(reply({ is_error: true, result }).value).toBeNull()
  })
  it.each([
    { api_error_status: 529, result: 'Overloaded' },
    { result: 'API Error: 500 Internal server error' },
    { result: 'API Error: Connection error.' },
  ])('stops for a failure of the API, so that the session is not saved: %o', (failure) => {
    expect(() => reply({ is_error: true, ...failure })).toThrow('The Claude API failed')
  })
  it('keeps the outcome of a request that would fail again', () => {
    expect(reply({ is_error: true, api_error_status: 400, result: 'API Error: 400 Too long' }).value).toBeNull()
  })
  it('does not take an answer about limits for one', () => {
    const structured_output = { word: 'speed limit resets' }
    expect(reply({ result: 'The limit resets at noon', structured_output }).value).toEqual(structured_output)
  })
  it('stops when sessions cannot run at all', () => {
    expect(() => parseReply('', Answer)).toThrow(SafeError)
    expect(() => reply({ is_error: true, total_cost_usd: 0, result: 'Not logged in' })).toThrow("didn't start")
  })
})

describe('a session that ends before it reads its brief', () => {
  afterEach(() => vi.unstubAllEnvs())
  it('fails that session, not the process', async () => {
    const dir = tempDir()
    const claude = join(dir, 'claude')
    writeFileSync(claude, '#!/bin/sh\nexec 0<&-\nexit 1\n')
    chmodSync(claude, 0o755)
    vi.stubEnv('PATH', `${dir}${delimiter}${process.env.PATH}`)
    vi.stubEnv('CLAUDE_CONFIG_DIR', dir)
    const longerThanThePipe = 'x'.repeat(1_000_000)
    await expect(claudeAgents()('question-reader', longerThanThePipe, Answer)).rejects.toThrow('without a result')
  })
})
