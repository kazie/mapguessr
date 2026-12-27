import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { QuestionSchema, type Question } from '@mapguessr/shared'
import { z } from 'zod'

const FILE = fileURLToPath(new URL('../../../content/fake-questions.json', import.meta.url))

/** Questions anyone may read, for tests and development. */
export const loadFakeQuestions = (): Question[] => z.array(QuestionSchema).parse(JSON.parse(readFileSync(FILE, 'utf8')))
