import { describe, expect, it } from 'vitest'

import type { CatalogQuizSummary } from '@/lib/api'

import {
  filterQuizLibraryRows,
  quizLibraryStatus,
  toQuizLibraryRow,
} from './quizLibraryModel'

const sample: CatalogQuizSummary = {
  id: 'frontend-foundations',
  title: 'Frontend Foundations',
  description: 'Quick checks on HTML, CSS, and basic browser behavior.',
  difficulty: 'beginner',
  estimatedTime: '8 min',
  questionCount: 4,
}

describe('quizLibraryModel', () => {
  it('maps catalog summaries to library rows from real fields only', () => {
    const row = toQuizLibraryRow(sample)
    expect(row).toEqual({
      id: 'frontend-foundations',
      title: 'Frontend Foundations',
      topic: 'Quick checks on HTML, CSS, and basic browser behavior.',
      difficulty: 'beginner',
      questionCount: 4,
      status: 'ready',
      estimatedTime: '8 min',
    })
  })

  it('derives empty vs ready status from question count (no dummy scores)', () => {
    expect(quizLibraryStatus(0)).toBe('empty')
    expect(quizLibraryStatus(1)).toBe('ready')
    expect(toQuizLibraryRow({ ...sample, questionCount: 0 }).status).toBe('empty')
  })

  it('filters by title, topic, difficulty, and slug', () => {
    const rows = [
      toQuizLibraryRow(sample),
      toQuizLibraryRow({
        ...sample,
        id: 'js-logic-check',
        title: 'JavaScript Logic Check',
        description: 'Practice reasoning about conditions.',
        questionCount: 0,
      }),
    ]
    expect(filterQuizLibraryRows(rows, 'html').map((r) => r.id)).toEqual(['frontend-foundations'])
    expect(filterQuizLibraryRows(rows, 'javascript').map((r) => r.id)).toEqual(['js-logic-check'])
    expect(filterQuizLibraryRows(rows, 'empty').map((r) => r.id)).toEqual(['js-logic-check'])
  })
})
