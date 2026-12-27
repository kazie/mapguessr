import { join } from 'node:path'
import { loadConfig, ROOT } from '@mapguessr/server/config.ts'

export const QUESTION_RULES = join(ROOT, 'content', 'QUESTION_RULES.md')

/** Drafts, reviews and anything else with answers in it. Ignored by git; never print what is in here. */
export const workDir = (): string => loadConfig().workDir
