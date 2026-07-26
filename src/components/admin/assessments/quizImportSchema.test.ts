import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import {
  QUIZ_BANK_CANONICAL_COLUMNS,
  QUIZ_BANK_SUPPORTED_TYPES,
  QUIZ_BANK_TEMPLATE_HEADERS,
  QUIZ_BANK_TEMPLATE_SAMPLE_ROWS,
  buildQuizBankTemplateCsv,
  normalizeQuizBankHeader,
} from './quizImportSchema'

const __dirname = dirname(fileURLToPath(import.meta.url))

describe('quizImportSchema', () => {
  it('maps readable template headers to the real import canonical columns only', () => {
    const normalized = QUIZ_BANK_TEMPLATE_HEADERS.map(normalizeQuizBankHeader)
    expect(normalized).toEqual([...QUIZ_BANK_CANONICAL_COLUMNS])
    expect(new Set(normalized).size).toBe(QUIZ_BANK_CANONICAL_COLUMNS.length)
  })

  it('includes only supported import fields (no extra invent columns)', () => {
    for (const row of QUIZ_BANK_TEMPLATE_SAMPLE_ROWS) {
      expect(Object.keys(row).sort()).toEqual([...QUIZ_BANK_CANONICAL_COLUMNS].sort())
    }
  })

  it('samples every supported question type', () => {
    const types = new Set(QUIZ_BANK_TEMPLATE_SAMPLE_ROWS.map((row) => row.question_type))
    for (const type of QUIZ_BANK_SUPPORTED_TYPES) {
      expect(types.has(type)).toBe(true)
    }
  })

  it('builds CSV whose first line matches readable headers', () => {
    const csv = buildQuizBankTemplateCsv()
    const firstLine = csv.split('\n')[0]
    expect(firstLine).toBe(QUIZ_BANK_TEMPLATE_HEADERS.join(','))
    expect(csv.split('\n').filter(Boolean).length).toBe(1 + QUIZ_BANK_TEMPLATE_SAMPLE_ROWS.length)
  })

  it('keeps the static template file in sync with generated headers', () => {
    const filePath = join(__dirname, 'templates', 'quiz-bank-import-template.csv')
    const fileCsv = readFileSync(filePath, 'utf8')
    const fileHeader = fileCsv.split(/\r?\n/)[0]
    expect(fileHeader).toBe(QUIZ_BANK_TEMPLATE_HEADERS.join(','))
    const normalized = fileHeader.split(',').map(normalizeQuizBankHeader)
    expect(normalized).toEqual([...QUIZ_BANK_CANONICAL_COLUMNS])
  })
})
