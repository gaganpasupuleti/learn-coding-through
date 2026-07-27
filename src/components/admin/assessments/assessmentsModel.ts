import type {
  AssessmentAssignment,
  AssessmentDeleteImpact,
  AssessmentQuizListItem,
  AssessmentQuizStatus,
  AssessmentUploadKind,
  AssessmentUploadPreview,
} from './assessmentApi'
import { canCommitAssessmentUpload } from './assessmentApi'

export const ASSESSMENT_TAB_IDS = ['library', 'questions', 'upload', 'assignments'] as const

export type AssessmentTabId = (typeof ASSESSMENT_TAB_IDS)[number]

export const ASSESSMENT_TAB_LABELS: Record<AssessmentTabId, string> = {
  library: 'Library',
  questions: 'Questions',
  upload: 'Upload',
  assignments: 'Assignments',
}

/** Results tab stays hidden — no admin results API in this phase. */
export const ASSESSMENT_RESULTS_AVAILABLE = false

export function isAssessmentTabId(value: string): value is AssessmentTabId {
  return (ASSESSMENT_TAB_IDS as readonly string[]).includes(value)
}

export function quizStatusLabel(status: AssessmentQuizStatus): string {
  switch (status) {
    case 'draft':
      return 'Draft'
    case 'published':
      return 'Published'
    case 'archived':
      return 'Archived'
    default:
      return status || 'Unknown'
  }
}

export function quizStatusVariant(
  status: AssessmentQuizStatus,
): 'default' | 'success' | 'warning' | 'danger' {
  switch (status) {
    case 'published':
      return 'success'
    case 'draft':
      return 'warning'
    case 'archived':
      return 'danger'
    default:
      return 'default'
  }
}

export function assignmentStatusLabel(status: string): string {
  switch (status) {
    case 'draft':
      return 'Draft'
    case 'published':
      return 'Published'
    case 'closed':
      return 'Closed'
    case 'archived':
      return 'Archived'
    default:
      return status || 'Unknown'
  }
}

export function uploadKindLabel(kind: AssessmentUploadKind): string {
  switch (kind) {
    case 'quiz_catalog':
      return 'Quiz catalog'
    case 'quiz_questions':
      return 'Questions'
    case 'quiz_assignments':
      return 'Assignments'
    default: {
      const _exhaustive: never = kind
      return _exhaustive
    }
  }
}

export function filterQuizLibrary(
  rows: AssessmentQuizListItem[],
  search: string,
): AssessmentQuizListItem[] {
  const q = search.trim().toLowerCase()
  if (!q) return rows
  return rows.filter((row) => {
    const haystack = [
      row.quiz_code,
      row.title,
      row.subject ?? '',
      row.topic ?? '',
      row.difficulty,
      row.status,
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(q)
  })
}

/** Faculty search: batch_code / quiz_code / title / assignment_code — never numeric ids. */
export function filterAssignments(
  rows: AssessmentAssignment[],
  search: string,
): AssessmentAssignment[] {
  const q = search.trim().toLowerCase()
  if (!q) return rows
  return rows.filter((row) => {
    const haystack = [
      row.assignment_code,
      row.quiz_code,
      row.batch_code,
      row.title,
      row.status,
      row.instructions ?? '',
    ]
      .join(' ')
      .toLowerCase()
    return haystack.includes(q)
  })
}

export function deleteImpactSummary(impact: AssessmentDeleteImpact): {
  counts: { label: string; value: number }[]
  hardDeleteEnabled: boolean
  recommendArchive: boolean
  reasons: string[]
} {
  return {
    counts: [
      { label: 'Attempts', value: impact.attempt_count },
      { label: 'Assignments', value: impact.assignment_count },
      { label: 'Questions', value: impact.question_count },
    ],
    hardDeleteEnabled: impact.delete_allowed,
    recommendArchive:
      impact.recommended_action === 'archive' ||
      !impact.delete_allowed ||
      impact.attempt_count > 0 ||
      impact.assignment_count > 0,
    reasons: impact.blocking_reasons.map((reason) => {
      switch (reason) {
        case 'has_attempts':
          return 'Students have already taken this quiz'
        case 'has_assignments':
          return 'This quiz is assigned to one or more batches'
        default:
          return reason.replace(/_/g, ' ')
      }
    }),
  }
}

export function previewHasBlockingErrors(preview: AssessmentUploadPreview | null): boolean {
  if (!preview) return true
  if (preview.forecast.reject > 0) return true
  if (preview.errors.length > 0) return true
  return preview.rows.some((row) => row.status === 'reject' || row.status === 'error')
}

export function uploadCommitEnabled(
  preview: AssessmentUploadPreview | null,
  previewedSinceFileChange: boolean,
): boolean {
  return (
    canCommitAssessmentUpload(preview) &&
    previewedSinceFileChange &&
    !previewHasBlockingErrors(preview)
  )
}

export function facultyApiMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (error instanceof Error && error.message.trim()) {
    return error.message
      .replace(/JobSpy/gi, 'Jobs')
      .replace(/quiz_pack/gi, 'assessment')
      .replace(/QuizPack/g, 'assessment')
  }
  return fallback
}

export type AssessmentRowErrorLike = {
  row?: number | null
  detail?: string | null
  message?: string | null
}

export function assessmentRowErrorsToCsv(errors: AssessmentRowErrorLike[]): string {
  const lines = ['row,detail']
  for (const err of errors) {
    const detail = String(err.detail ?? err.message ?? '').replace(/"/g, '""')
    const row = err.row == null ? '' : String(err.row)
    lines.push(`${row},"${detail}"`)
  }
  return `${lines.join('\n')}\n`
}

export function downloadAssessmentRowErrors(
  errors: AssessmentRowErrorLike[],
  filename: string,
): void {
  const blob = new Blob([assessmentRowErrorsToCsv(errors)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}
