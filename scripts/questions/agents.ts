import { spawn, type ChildProcess } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { ROOT } from '@mapguessr/server/config.ts'
import { z } from 'zod'
import { SafeError, UsageLimitError } from './errors.ts'
import { QUESTION_RULES } from './paths.ts'

const RESEARCH = ['WebSearch', 'Bash(node scripts/lookup.ts *)']
/** What each agent may use. Its model, effort and instructions are in `.claude/agents/<name>.md`. */
const AGENT_TOOLS = {
  'question-planner': [],
  'question-writer': RESEARCH,
  'question-verifier': RESEARCH,
  'question-guesser': [],
  'question-reader': [],
  'question-reviewer': [],
} as const satisfies Record<string, readonly string[]>
export type AgentName = keyof typeof AGENT_TOOLS

interface AgentReply<T> {
  /** Null when the session ended without a usable answer. */
  value: T | null
  /** As the CLI reports it: what the session would cost through the API. */
  costUsd: number
}

/** Runs one headless session and returns its answer in the shape of `schema`. */
export type AskAgent = <T>(agent: AgentName, brief: string, schema: z.ZodType<T>) => Promise<AgentReply<T>>

const SESSION_TIMEOUT_MS = 40 * 60 * 1000
/** A lookup may have to wait for its turn at Wikidata. */
const LOOKUP_TIMEOUT_MS = 10 * 60 * 1000

const ResultSchema = z.object({
  is_error: z.boolean(),
  subtype: z.string(),
  total_cost_usd: z.number(),
  api_error_status: z.number().nullish(),
  result: z.string().optional(),
  structured_output: z.unknown().optional(),
})

/** What the CLI says when the API failed, with a status only sometimes. A 4xx would fail again. */
const API_FAILURE = /^API Error: (?!4\d\d\b)/

/** Only the reset time of a limit message: the rest of a reply could hold question content. */
const USAGE_LIMIT = /\b(?:hit|reached) your (?:[\w-]+ ){0,3}limit\b|\busage limit reached\b/i
const RESET_TIME = /\bresets?\b[\w :,]{0,40}(?:\([\w/+-]{1,40}\))?/i

/** Reads the output of `claude -p --output-format json`. Throws when a retry of the same session makes no sense. */
export function parseReply<T>(output: string, schema: z.ZodType<T>): AgentReply<T> {
  const session = parseResult(output)
  if (session.is_error) {
    const message = session.result ?? ''
    if (session.api_error_status === 429 || USAGE_LIMIT.test(message)) {
      throw new UsageLimitError(
        `Claude usage limit reached; ${RESET_TIME.exec(message)?.[0].trim() ?? 'no reset time given'}`,
      )
    }
    if ((session.api_error_status ?? 0) >= 500 || API_FAILURE.test(message)) {
      throw new SafeError('The Claude API failed. Go on with the same run later')
    }
    if (session.total_cost_usd === 0) throw new SafeError(`The Claude session didn't start (${session.subtype})`)
  }
  const answer = schema.safeParse(session.structured_output)
  return {
    value: !session.is_error && answer.success ? answer.data : null,
    costUsd: session.total_cost_usd,
  }
}

function parseResult(output: string): z.infer<typeof ResultSchema> {
  try {
    return ResultSchema.parse(JSON.parse(output))
  } catch {
    throw new SafeError('The Claude session ended without a result')
  }
}

const running = new Set<ChildProcess>()
process.on('exit', () => running.forEach((child) => child.kill()))

/** Null when the session hung and was stopped. */
function runClaude(args: string[], brief: string): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const child = spawn('claude', args, {
      cwd: ROOT,
      env: { ...process.env, BASH_DEFAULT_TIMEOUT_MS: String(LOOKUP_TIMEOUT_MS) },
      stdio: ['pipe', 'pipe', 'ignore'],
    })
    running.add(child)
    let hung = false
    const timer = setTimeout(() => {
      hung = true
      child.kill()
    }, SESSION_TIMEOUT_MS)
    let output = ''
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => (output += chunk))
    child.on('error', () => reject(new SafeError("Can't run `claude`: is it installed?")))
    child.on('close', () => {
      running.delete(child)
      clearTimeout(timer)
      resolve(hung ? null : output)
    })
    // A session that ends early closes its input; 'close' then reports the failure.
    child.stdin.on('error', () => {})
    child.stdin.end(brief)
  })
}

/**
 * The runner for real sessions. They bill the account that CLAUDE_CONFIG_DIR names. There is no default, so that a run
 * never bills an account by accident.
 */
export function claudeAgents(): AskAgent {
  if (!process.env.CLAUDE_CONFIG_DIR) {
    throw new SafeError('Set CLAUDE_CONFIG_DIR to the Claude account to bill, such as ~/.claude-work')
  }
  const rules = `<question-rules>\n${readFileSync(QUESTION_RULES, 'utf8')}\n</question-rules>`
  return async (agent, brief, schema) => {
    const tools = AGENT_TOOLS[agent]
    const output = await runClaude(
      [
        '--print',
        ...['--agent', agent],
        // It speaks for people who never saw the rules.
        ...(agent === 'question-guesser' ? [] : ['--append-system-prompt', rules]),
        ...['--tools', tools.map((tool) => tool.replace(/\(.*/, '')).join(',')],
        ...['--allowedTools', tools.join(',')],
        // Nobody answers prompts. The rules and the brief are all an agent needs: no plugins, memory or CLAUDE.md.
        ...['--permission-mode', 'dontAsk', '--setting-sources', 'project', '--strict-mcp-config'],
        ...['--settings', JSON.stringify({ claudeMdExcludes: ['**/CLAUDE.md'], autoMemoryEnabled: false })],
        '--no-session-persistence',
        ...['--output-format', 'json'],
        ...['--json-schema', JSON.stringify(z.toJSONSchema(schema, { target: 'draft-7', io: 'input' }))],
      ],
      brief,
    )
    // What a hung session cost is unknown. Its ideas are lost, and the run goes on.
    if (output === null) return { value: null, costUsd: 0 }
    return parseReply(output, schema)
  }
}
