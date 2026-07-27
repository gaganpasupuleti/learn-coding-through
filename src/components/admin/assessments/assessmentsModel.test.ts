import { describe, expect, it } from 'vitest'

import type { AssessmentDeleteImpact, AssessmentUploadPreview } from './assessmentApi'
import { canCommitAssessmentUpload } from './assessmentApi'
import {
  ASSESSMENT_RESULTS_AVAILABLE,
  ASSESSMENT_TAB_IDS,
  assessmentRowErrorsToCsv,
  deleteImpactSummary,
  filterAssignments,
  filterQuizLibrary,
  uploadCommitEnabled,
  uploadKindLabel,
} from './assessmentsModel'

const sampleQuiz = {
  quiz_code: 'html-basics',
  title: 'HTML Basics',
  subject: 'Web',
  topic: 'HTML',
  difficulty: 'beginner',
  question_count: 4,
  assignment_count: 1,
  status: 'published',
  updated_at: null,
}

const sampleAssignment = {
  assignment_code: 'html-cohort-a-1',
  quiz_code: 'html-basics',
  batch_code: 'cohort-a',
  title: 'Week 1 HTML check',
  status: 'draft',
  available_from: null,
  due_at: null,
  attempts_allowed: null,
  pass_percentage: null,
  shuffle_questions: true,
  shuffle_options: true,
  instructions: null,
  created_at: null,
  updated_at: null,
}

function preview(partial: Partial<AssessmentUploadPreview> = {}): AssessmentUploadPreview {
  return {
    preview_token: 'tok-1',
    checksum: 'sha256:abc',
    kind: 'quiz_questions',
    forecast: { insert: 2, update: 0, archive: 0, delete: 0, skip: 0, reject: 0 },
    impact: { quizzes_touched: 1, questions_touched: 2, assignments_touched: 0 },
    rows: [{ row_number: 2, action: 'CREATE', status: 'valid', entity_key: 'html-basics/q1', message: null }],
    errors: [],
    ...partial,
  }
}

describe('assessmentsModel', () => {
  it('ships library, questions, upload, and assignments — not results', () => {
    expect(ASSESSMENT_TAB_IDS).toEqual(['library', 'questions', 'upload', 'assignments'])
    expect(ASSESSMENT_RESULTS_AVAILABLE).toBe(false)
  })

  it('filters library by faculty codes and topics (no dummy scores)', () => {
    const rows = [
      sampleQuiz,
      { ...sampleQuiz, quiz_code: 'css-basics', title: 'CSS Basics', topic: 'CSS', status: 'draft' },
    ]
    expect(filterQuizLibrary(rows, 'html').map((r) => r.quiz_code)).toEqual(['html-basics'])
    expect(filterQuizLibrary(rows, 'draft').map((r) => r.quiz_code)).toEqual(['css-basics'])
  })

  it('searches assignments by batch_code and quiz_code, never requiring numeric ids', () => {
    const rows = [
      sampleAssignment,
      { ...sampleAssignment, assignment_code: 'css-b', quiz_code: 'css-basics', batch_code: 'cohort-b' },
    ]
    expect(filterAssignments(rows, 'cohort-a').map((r) => r.assignment_code)).toEqual([
      'html-cohort-a-1',
    ])
    expect(filterAssignments(rows, 'css-basics').map((r) => r.batch_code)).toEqual(['cohort-b'])
  })

  it('blocks hard delete when impact says so and recommends archive', () => {
    const blocked: AssessmentDeleteImpact = {
      quiz_code: 'html-basics',
      attempt_count: 3,
      assignment_count: 1,
      question_count: 8,
      delete_allowed: false,
      recommended_action: 'archive',
      blocking_reasons: ['has_attempts', 'has_assignments'],
    }
    const summary = deleteImpactSummary(blocked)
    expect(summary.hardDeleteEnabled).toBe(false)
    expect(summary.recommendArchive).toBe(true)
    expect(summary.counts.map((c) => c.label)).toEqual(['Attempts', 'Assignments', 'Questions'])
    expect(summary.reasons[0]).toMatch(/already taken/i)
  })

  it('never allows upload commit without a preview token', () => {
    expect(canCommitAssessmentUpload(null)).toBe(false)
    expect(canCommitAssessmentUpload(preview({ preview_token: '' }))).toBe(false)
    expect(uploadCommitEnabled(preview(), false)).toBe(false)
    expect(uploadCommitEnabled(preview({ forecast: { ...preview().forecast, reject: 1 } }), true)).toBe(
      false,
    )
    expect(uploadCommitEnabled(preview(), true)).toBe(true)
    expect(uploadKindLabel('quiz_catalog')).toBe('Quiz catalog')
  })

  it('builds downloadable assessment row-error CSV', () => {
    const csv = assessmentRowErrorsToCsv([
      { row: 2, detail: 'missing quiz_code' },
      { row: null, detail: 'sheet "X" has "bad,quote"' },
    ])
    expect(csv).toContain('row,detail')
    expect(csv).toContain('2,"missing quiz_code"')
    expect(csv).toContain(',"sheet ""X"" has ""bad,quote"""')
  })
})
